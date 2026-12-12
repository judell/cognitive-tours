@AGENTS.md
Last updated: December 11 2026

# CLAUDE.md — The Cognitive Bridge
> This file is the cognitive layer — the bridge between intent (Spec Kit), 
> understanding (waypoints and tours), and code.

<!-- COGNITIVE LAYER START -->

# Cognitive Tours — Project State for AI Agents

> Read this before touching any code or making any suggestions.
> This is the cognitive layer — the bridge between intent (Spec Kit) and code.

---

## What this project is

**Cognitive Tours** is a software comprehension tool where developers create
waypoints and guided tours to navigate intent, decisions, and code together.
The core thesis: understanding cannot be outsourced or automated. Tours you
create yourself repair your own cognitive debt. AI is a scaffold, not a substitute.

**Domains:** cognitive.tours | cognitivetours.dev
**GitHub:** margaretstorey/cognitive-tours
**Research foundation:** Triple Debt Model paper, ACM Queue: https://queue.acm.org/doi/10.1145/3807966 (preprint arXiv:2603.22106)

---

## Current technical state

### What is built and working
- Next.js 16 + TypeScript + Tailwind + React Flow (@xyflow/react 12)
- SQLite + Prisma persistence — data survives page refresh
- Three-panel layout: graph (left), waypoint detail (right), tour bar (top)
- 8 waypoint types with colour coding
- Tours with Next/Prev navigation and tour focus mode 
- Edge dimming fixed — both endpoints must be outside the active tour for an edge/label to dim ✅
- Edge labels showing relationships between waypoints
- filePath field on waypoints with clipboard copy and VS Code link
- Create, edit, delete waypoints and tours
- Drag to connect waypoints with optional edge label prompt
- 30+ seeded waypoints and 4 tours (self-documenting — the app documents itself)
- Spec Kit installed with constitution at .specify/memory/constitution.md
- Filter/hide waypoints by type - toggle panel with active badge ✅
- Deployed to Vercel with Turso persistent SQLite (survives deploys, shared across users) ✅
- Root component renamed CognitiveToursApp, repo renamed to cognitive-tours ✅
- Page title fixed (was showing default "Create Next App") ✅
- Git repository reconnected in Vercel project settings — see Known Issues ✅
- README written and reflects current project state ✅
- Constitution updated to Cognitive Tours (v1.3.0) ✅  
- ADR 003 (Use Turso) written at docs/adr/003-use-turso.md ✅
- tours/ folder established for markdown tour exports ✅
- Docent mode — per-step narrative on tour stops, displayed in amber bar below tour bar ✅
- Markdown view for tours (toggle from tour bar) + dated snapshot export to tours/ folder (well manually) ✅
- Optional waypoint description — missing description currently shows an error; should fail gracefully (show nothing) ✅
- VS Code links in markdown view — filePath should render as a clickable vscode://file/... link in TourMarkdownView, matching the behaviour in the detail panel ✅
- Search/filter bar on graph — graph is getting dense; need a way to find nodes quickly by name so added this, also has a filter by type! ✅
- Alphabetical ordering in tour waypoint picker — make it easier to find waypoints when adding stops to a tour ✅
- Playwright test for docent mode amber bar ✅
- End-to-end docent feature tour ("Building Docent Mode — From Need to Test") ✅
- Playwright test isolation fixed (June 30) — Root cause was db.ts and prisma.config.ts both defaulting to Turso whenever TURSO_DATABASE_URL was present in the environment, regardless of NODE_ENV, meaning local dev and test runs were silently writing to production. Fixed both files to key off NODE_ENV === 'production' explicitly. Added .env.test and a Playwright webServer config pointing to an isolated prisma/test.db. Added afterEach teardown hooks so tests clean up what they create. Confirmed across multiple runs: test.db stays stable in size, dev.db and Turso are both untouched by test runs. ✅ 
- Full map mode added — a view of the entire graph (not scoped to a single 
  tour), using existing type filters; button labels reworked to help the 
  UI tell a clearer story of graph vs. tour vs. full map ✅
- UI polish pass (Sessions 11-12) — app title/tagline added above tour bar; 
  tour control bar contrast improved; markdown/graph view toggle relabeled 
  and made symmetric; landing state and empty right-panel onboarding 
  content added; modal scrolling fixed (tour edit + waypoint edit); 
  markdown view active-stop highlighting and Prev/Next scroll-to-heading; 
  escape key exits tour (yields to modal/input focus first) ✅
- Waypoint panel restructured — Add Waypoint and Filter controls moved into 
  a fixed header inside the panel; panel is now collapsible with an 
  always-visible expand tab, auto-re-expands when switching tours. 
  Resolves the "hide in markdown view" concern differently than planned: 
  rather than force-hiding based on view mode, the user can collapse it 
  themselves when it's not useful, and it comes back automatically when 
  likely needed (tour switch). ✅
- Fixed a bug where the waypoint panel wrongly stayed hidden when 
  returning to full map ✅
- Graph view is now the default (not markdown); persists across tour 
  switches, resets to graph view when returning to full map ✅
- Tour zoom/fit — selecting a tour zooms/pans to fit just that tour's 
  nodes near the top of the screen; returning to full map re-fits to show 
  everything (fixed a min-zoom clamping bug that was clipping nodes) ✅
- Tour stop focus (Oct 20) — during a tour the camera follows the current 
  stop: selecting a tour, Next, Prev and Resume center it at a readable 
  zoom (at least 1.0, at most 1.5); node positions never change. 
  Spotlight: current stop scaled 1.2× with a heavier ring/glow and drawn 
  on top, other stops at 85% opacity (50% until Oct 21; raised so tours 
  print clearly), non-tour nodes at 20%. "Show whole 
  tour" in Tour Controls switches to the fit-all-stops view ("Back to 
  stop" returns); stepping always returns to following. Note this 
  replaces "selecting a tour fits the whole tour" above: the whole-tour 
  fit is now the overview toggle. Since Dec 9 the focus (and every fit) 
  centres in the part of the map not under the floating panel; see "The 
  panel floats over the map". **Since Dec 9 this was the alternative, 
  "Follow the stop", not the default, and on Dec 10 it was removed from 
  this instance:** see "The whole tour stays in frame" below ✅ (Dec 10: 
  the 20 % dimming of non-tour waypoints is also gone on this instance; 
  see "A tour is read by clicking".)
- Tour title/description given their own non-overlapping row above the 
  graph ✅ (The header and tour bar became one row on Dec 9; this tour 
  title row stays, below it, during a tour. Since Dec 9 it is one line, 
  the name and an eye icon that opens the description in a dialog; see 
  "The whole tour stays in frame".)
- "Next up" narrative (renamed from "Where to next") moved into TourBar as 
  a second row, graph-view only ✅
- Search box moved to a compact top-right overlay on the canvas ✅
- "+ New Tour" ungrouped from the tour dropdown; toolbar button order 
  tidied (Edit tour → New Tour → Markdown View, Export moved far right) ✅
- Markdown view field labels added: "What this is:", "Notes:", "Tour 
  Description:", "Where to next:"/"Next up:"  ✅
- Simplified empty-panel onboarding text ✅
- Bigger/bolder app title and tagline on black header ✅ (Since Dec 9 the 
  header and tour bar are one row: the title is text-lg, the tagline 
  text-sm beside it; see "One row above the map".)
- New waypoint type: Deprecated (black background, white text) ✅
- Select all / Select none buttons added to the waypoint type filter panel — 
  makes it fast to isolate a single type (e.g. clear all, then check just 
  "Feature" to see the feature map) instead of toggling 7 checkboxes 
  individually. ✅
  - Seed-from-backup script (scripts/seed-from-backup.ts) — refreshes 
  dev.db from a production /api/data backup JSON, clearing and replacing 
  existing local waypoints/edges/tours rather than appending. Guarded the 
  same way db.ts/prisma.config.ts are (explicit NODE_ENV check) — never 
  targets test.db or Turso. Run manually, periodically, not part of the 
  automated test flow. ✅
  - SETUP.md written — instructions for cloning to a separate repo and running an independent instance against your own database/project, so a collaborator can explore freely without touching production ✅
  - Filter panel closes on click-away — any click outside the panel now 
  dismisses it, including on the graph canvas, nodes and edges (Oct 20; 
  reverses the earlier "fine as-is" call after testing as a student). 
  The canvas case had silently failed because React Flow's pan/zoom stops 
  `mousedown` bubbling; the listener in TourBar.tsx now uses a 
  capture-phase `pointerdown`. Covered by a Playwright test ✅
  - Stop numbers and waypoint type badges added to markdown view/export — 
  the Edit Tour view now shows each stop's position number (updates live 
  on reorder), and TourMarkdownView/tour-markdown.ts now render each 
  stop's waypoint type alongside label/description, matching what the 
  graph's detail panel already showed ✅
  - Export full map — new "Export full map" button (top-right, full map view 
  only) exports all waypoints as markdown, grouped by type and alphabetical 
  within each group, with waypoint IDs for reference. No narratives or 
  stop numbers, since full map isn't a sequence. Existing tour export 
  button relabeled "Export tour" for clarity. Reuses/extends 
  tour-markdown.ts rather than duplicating export logic. Could serve as a 
  manual backup alongside /api/data, though not yet relied on for that. ✅
  - Layer filter presets — Intent Layer, Technical Layer, and Other buttons 
  added to the waypoint type filter panel, alongside Select all/Select 
  none. Intent Layer: Goal, User Need, Feature, ADR, Test, AI Instruction. 
  Technical Layer: ADR, Code Component, Test, Risk. Other: Open Question, 
  Deprecated. ADR and Test are intentionally dual-layer. Resolves the 
  open question of whether waypoint types map to Triple Debt layers by 
  subject or function ✅
- Filter panel resets on tour load — waypoint type filters clear back to 
  default when switching to a new tour, rather than carrying over a 
  filter state that may not make sense for the newly selected tour ✅
   Tour Controls panel (Phase 1 & 2, Session 14) — new right-hand panel, 
  active only in tour mode (hidden in full map and markdown view), 
  collapsible independently from the waypoint panel. Prev/Next buttons, 
  step indicator, and next-stop commentary moved out of TourBar into this 
  panel. Tour selector, filter, New Tour, Edit tour, Export buttons remain 
  in TourBar. Exit-tour still via Escape or selecting a new tour from the 
  dropdown — no dedicated exit button added. ✅
  - Tour Controls panel completed (Session 14) — linked artifact block added 
  (matches Waypoint panel behavior); description truncates to ~10 lines 
  with "More" (only shown when content actually overflows), notes shown 
  below if space allows, both collapse on stop change; Prev/Next, step 
  indicator, and Exit tour pinned at the top (Exit tour styled red, Next 
  grays out on last stop instead of "Finish"); "Next stop" commentary 
  section restyled amber (was red), moved to bottom of scrollable content; 
  panel widened and title font increased to match Waypoint panel. ✅
- Waypoint panel consistency pass (Session 14) — Edit/Delete/Add Waypoint 
  buttons moved to a pinned row at the top (was bottom); title font size 
  increased to match Tour Controls; "Select a tour to begin understanding, 
  or create a new one" text moved here from TourBar, shown in the 
  "Getting oriented" empty state. ✅
- Tour suspend/resume (Session 14) — selecting a graph node that isn't the 
  current tour stop while a tour is active now suspends the tour (Tour 
  Controls closes gracefully, Waypoint panel opens showing the clicked 
  node) rather than desyncing Tour Controls. A "Resume tour" button in the 
  Waypoint panel returns to the exact stop left off. Exit tour still fully 
  ends the tour during suspension. ✅
- Full map mode cleanup (Session 14) — returning to full map now clears 
  the selected waypoint (shows "Getting oriented" empty state instead of 
  a stale selection). ✅
- Markdown view next-stop commentary recolored red → amber, matching 
  graph view. ✅
- TourBar scope reduced (Session 14) — now handles only tour 
  selector/switcher, + New Tour, waypoint-type Filter, Edit tour, 
  Markdown/Graph toggle, and Export buttons, plus the tour editor popup. 
  (Since Dec 9 it renders just those controls, as pills inside the 
  header's one row; see "One row above the map".) 
  Navigation (Prev/Next, step count) and the docent narrative bar moved 
  out into the Tour Controls panel earlier this session; the "select a 
  tour" prompt moved into the Waypoint panel. Waypoint renamed from "TourBar 
  — tour navigation" to "TourBar" to reflect this. ✅
- New waypoints appear where the cursor last was on the map (Oct 27), 
  replacing the Jul 8 top-right-of-the-map placement, which landed 
  off-screen once you'd zoomed or panned. The position is taken when 
  the form opens. From the canvas's + Add Waypoint it goes just below 
  the button; if the cursor never came over the map, mid-view; always 
  inside the visible map. Several in a row stack in a column instead 
  of on top of each other. Markdown view and the empty-map screen keep 
  the old placement. Covered by a Playwright test ✅ 
  **Since Nov 8, your last click on the map comes first:** a new 
  waypoint (from either + Add Waypoint) goes where you last clicked 
  on empty canvas, or just below a waypoint you clicked, as long as 
  that spot is still in view (it's kept in map coordinates, so 
  panning or zooming after doesn't shift it); otherwise the cursor 
  rule above. Asked for because the canvas's button always put new 
  waypoints top right. Covered by a Playwright test ✅
- Tour Controls text one more size larger (Nov 3), for projecting and 
  the demo video: every size in the panel stepped up together (stop 
  title text-lg, body and buttons text-base, small print text-sm), 
  after the Oct 21 step. Panel width unchanged; the Prev/Next/Exit row 
  still fits on one line ✅
- Double-click a waypoint on the graph to edit it (Nov 4): it opens 
  the same form as Edit in the Waypoint panel (`onNodeDoubleClick` in 
  WaypointGraph.tsx). Nodes carry React Flow's `nopan` class, so the 
  double-click no longer zooms in; double-clicking empty canvas still 
  does. During a tour, the first click still suspends the tour as 
  before, and Resume tour works after the form closes. Covered by a 
  Playwright test ✅ (Dec 10: a double-click no longer edits. On a door 
  it descends into the diagram the door opens; on any other waypoint it 
  does nothing; Edit is under the card's More. See "Double-click 
  descends; a plain breadcrumb trail".)
- New waypoint, edge and tour ids get a random ending (Nov 5; 
  `newId()` in CognitiveToursApp.tsx). They were the bare millisecond 
  (`w-${Date.now()}`), so two saves in the same millisecond got the 
  same id; the server refused the second and the app quietly removed 
  it from the map ("Failed to save waypoint."). Found because parallel 
  test runs hit it about 1 in 6; two people on one team site could 
  too. Existing ids are unchanged ✅
- Tour editor shows where each bridge leads (Nov 5; TourBar.tsx). Each 
  stop's narrative box is headed "→ to stop N+1: <label>" (the last 
  stop's reads "Closing words (optional)") and updates on reorder; a 
  "Show description" toggle on each stop shows the waypoint's 
  description, read-only, while you write. Each stop has its type's 
  colour as a chip and a left border; markdown view shows the same 
  chip (exports stay plain text). Narrative data is unchanged. Covered 
  by a Playwright test ✅
- An icon per waypoint type (Nov 5; `app/lib/waypoint-icons.tsx`, 
  `lucide-react` pinned at 0.460.0), so types can be told apart without 
  colour (colour-blind readers, black-and-white printouts). Goal Flag, 
  User Need User, Feature Puzzle, ADR Scale, Code Component Code, Test 
  FlaskConical, Risk TriangleAlert, AI Instruction Bot, Open Question 
  CircleHelp, Deprecated Archive. Shown beside the type name, never 
  instead of it: on graph nodes (14px; node size unchanged, the user's 
  pick from a mockup of three placements), the detail panel badge, the 
  type filter (so it doubles as a legend), and the type chips in Edit 
  tour and markdown view. Icons are `aria-hidden`; exports stay plain 
  text. Covered by a Playwright test ✅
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

- **A red halo on what's new to you** (Nov 7; `app/lib/seen.ts`). 
  Waypoints and tour stops added since this browser last looked (by a 
  suggest skill, or a teammate on a shared site) get a red ring and 
  glow: a waypoint on the graph until you click into its **Description** 
  field (double-click it to open the form; since Nov 10, a plain click 
  or selecting it no longer counts, so the halo reminds you it still 
  needs your words) or it has a description; a stop in **Edit tour**, with a 
  "new" label, until you click into its narrative box or it has a 
  narrative. The browser remembers what it has seen in localStorage 
  (`cognitiveTours.seen`), per site; on a browser's first visit 
  everything there counts as seen, so nothing lights up, and what you 
  make yourself in the app is never new to you. No schema change, not 
  in exports or markdown view. Asked for while trying the 0.2.0 suggest 
  skills ("the new waypoints can be hidden"); chosen over a dashed 
  border on every empty waypoint, which would mark old ones too. 
  Covered by `tests/new-halo.spec.ts` ✅ 
  **What you just made glows too** (Nov 8): a waypoint you create in the 
  app gets the same red ring, under the same rule since Nov 10: until 
  you click into its Description field or it has a description (one 
  created with a description doesn't glow; a click no longer clears it). 
  This page view only, never added to the seen list. The map centres on 
  it (zoom 1.0–1.5). On load, the map zooms to fit the new waypoints a 
  skill or teammate added. Covered by `tests/basic.spec.ts` and 
  `tests/new-halo.spec.ts` ✅ 
  **A lighter ring** (Dec 11, `frame-box-as-stop`; Jon: "make the adr 
  border less red"): the halo is `ring-2 ring-offset-2 ring-red-400 
  shadow-md shadow-red-400/40`, half the weight of the first 
  `ring-4 ring-red-500`, still told apart from a tour's amber rings.

- **The map makes room for new waypoints** (Nov 7; `app/lib/make-room.ts`), 
  like pushing sticky notes aside: layout *adjustment*, not automatic 
  layout, so the map you know stays put. Waypoints that overlap a new 
  one are pushed straight away from it, the shorter way (along x or y), 
  and can push others in turn; nothing else moves, and the result is 
  the same in every browser. It runs when you create a waypoint, when 
  you drop a dragged one on others, and once on load around the 
  red-halo waypoints a skill or teammate added; moved waypoints slide 
  into place and save like a drag. After Misue, Eades, Lai and 
  Sugiyama, "Layout adjustment and the mental map" (1995), and Storey 
  and Müller, "Graph layout adjustment strategies" (GD '95). The user's 
  call (Nov 7): automatic, not a button ("cumbersome"). Tests keep 
  test.db stable despite it: `tests/snapshot-positions.ts` 
  (globalSetup) records every position before a run and 
  `tests/keep-positions.ts` puts back anything pushed aside. Covered by 
  `tests/make-room.spec.ts` ✅

- **Deletes can be undone** (Nov 10; `CognitiveToursApp.tsx`). After 
  deleting a waypoint or a link, a toast at the bottom centre reads 
  "Deleted <label>. Undo" (or "Deleted link <from> → <to>. Undo") for 
  10 seconds or until the next delete, and Ctrl/⌘-Z undoes the most 
  recent delete, then the one before (up to 20). Ctrl/⌘-Z is ignored 
  while typing in a field or with a form, the tour editor or a dialog 
  open, so it never fights text undo. Undoing a waypoint puts back, 
  with the same ids, the waypoint (label, type, description, notes, 
  file path, position), every link it had, and its stop in each tour, 
  with its narrative, at its old position in the tour's *current* stop 
  list, so stops added or moved since are kept. A restored waypoint 
  gets no red halo. This page view only: a reload empties the stack. 
  If something it needs is gone (a tour or the other end of a link 
  deleted meanwhile), it restores what it can and says what it 
  couldn't. No server or schema change: it re-sends the usual POST/PUT 
  calls, with the edit passcode. The user asked for it ("I need 
  this") and chose deletes only for a first version; tour deletes and 
  undo for edits and moves are left for later. Covered by 
  `tests/undo.spec.ts` ✅

- **Select several waypoints and delete them as one** (Dec 9; 
  `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). Shift+drag a box on 
  the map, or ⌘/Ctrl-click to add one (React Flow's defaults; until now 
  the box drew and then nothing stayed selected, because each node's 
  selected flag came only from the panel's single selection). The 
  panel's selected waypoint is always part of the batch, so everything 
  highlighted is what the bar acts on. With two or more selected, a 
  **selection bar** at the bottom of the canvas reads "N waypoints 
  selected", with **Delete** and **Clear**. Delete asks first ("Delete 
  N waypoints, their M links and their S stops in K tours?", Keep / 
  Delete); tours themselves stay, even with no stops; if the current 
  tour stop is in the batch the tour ends (a single delete of the 
  current stop just moves the tour on). One undo entry for the batch: 
  "Deleted N waypoints. Undo", or ⌘/Ctrl-Z, restoring waypoints first, 
  then links (one between two deleted waypoints needs both back), then 
  each tour's stops at their old indexes. Escape clears the selection 
  (capture phase, so it never leaves a tour); so does a click on empty 
  canvas or on a waypoint outside the group. React Flow covers a 
  multi-selection with a drag rectangle, so the group moves together 
  (every position saves) and a click on a waypoint *inside* it lands 
  on the rectangle, not the waypoint. **Also fixed on the way:** the 
  graph rebuilds its node list from the waypoints on every change, and 
  a node without `measured` makes React Flow forget that node's size 
  until it re-measures; WebKit (Bram's app pane) didn't, so a box 
  selected every waypoint there and dragging logged "node is not 
  initialized". The graph now keeps each node's measured size (from 
  React Flow's `dimensions` changes) and passes it back. Verified in 
  Chromium and WebKit. Asked for while clearing a 15-waypoint 
  first-tours draft from a Bram Studio map ("the user innovation 
  toolkit angle. I want that feature."). Not included: bulk edit, bulk 
  tour deletion. Covered by `tests/batch-delete.spec.ts` ✅

- **Two more waypoint types, Operation and Model** (Dec 9; 
  `app/lib/types.ts`, `waypoint-colors.ts`, `waypoint-icons.tsx`, 
  `TourBar.tsx`). An **Operation** is a unit of runtime work with an 
  input and an output (transcribe, align words to audio, identify 
  speakers), performed by a script or binary; a **Model** is the 
  downloaded artifact an operation runs on (whisper large-v3, Parakeet). 
  Operation is teal with a workflow icon, Model indigo with a brain; 
  both are in the Technical Layer preset. The convention for an 
  Operation's description is *In:*, *Out:*, *Run by:*; no schema change 
  (the type is a string in the database) and existing waypoints are 
  untouched. Added for a map of Bram Studio, a speech pipeline, where 
  the five things it does to audio were filed as Code Components, which 
  says where they live, not what they do, and the models they use had 
  no type at all. The plugin skills still list the original ten types; 
  teaching them the new two is a follow-up (plugin version bump). This 
  is also evidence for the open question of whether the type list 
  should be configurable per site. Intended edges are in the ontology 
  section below ✅

- **Links can be edited: a panel, end symbols, and reattachable ends** 
  (Dec 9; `app/components/LinkDetail.tsx` new, `WaypointGraph.tsx`, 
  `CognitiveToursApp.tsx`, `app/api/edges/`, one migration 
  `add_edge_style_and_handles`). Until now a link was a plain line from 
  right-middle to left-middle whose only edit was double-click to 
  delete. **The panel:** click (or double-click) a link and the 
  right-hand panel becomes **About this link**: *From* and *to*, each 
  with its type chip; the label editable in place like a waypoint's 
  description (click it or **+ Add a label**; Save / Cancel, ⌘/Ctrl-Enter 
  saves, Escape cancels, moving on with unsaved text asks "Save your 
  changes?"); **Reverse** (swaps the ends, each keeping its attachment 
  point) and **Delete**, red, with the usual Undo toast. A link or a 
  waypoint is selected, never both; empty canvas clears; Escape clears 
  the link (capture phase, so it never leaves a tour); during a tour, 
  selecting a link suspends it like clicking a non-stop waypoint, and 
  Resume tour returns. Double-click on a link now opens the panel 
  instead of deleting. New `PUT /api/edges/<id>` 
  (`{label?, source?, target?, startMarker?, endMarker?, lineStyle?, 
  sourceHandle?, targetHandle?}`, passcode-checked, 404 on an unknown 
  id, 400 on an unknown value); `updateEdge` in CognitiveToursApp is 
  optimistic with rollback ("Failed to update link."). **End symbols and 
  line:** two rows in the panel, "At <from>" and "At <to>", each 
  none / arrow / diamond / circle, and a Solid / Dashed toggle; each 
  click saves at once. Arrow is React Flow's closed arrowhead; diamond 
  and circle are two `<marker>` definitions on the canvas 
  (`EdgeMarkerDefs`), filled in the line's grey; dashed is a dash 
  pattern; a dimmed link (tour, search) dims as a whole, symbols 
  included (the `ct-dimmed` class on the edge group, not opacity on the 
  path). **Link label size:** an **Aa** button in the canvas's corner 
  controls cycles every link label through 10, 13 and 16 px and 
  remembers the choice in this browser (localStorage 
  `cognitiveTours.linkLabelSize`); React Flow measures a label's 
  background only when its text changes, so the labels are left out for 
  one frame on a size change and come back at the new size (Jon, Dec 9: 
  "a very concise affordance to increase the font of all the labels"). 
  (Dec 11: the Aa button is gone, replaced by a size that follows the 
  zoom; see "Link size follows the zoom".) 
  **Lines and symbols are bigger, and follow Aa** (Dec 9, 
  `bigger-link-symbols`): every link is 2 px wide and the end symbols 
  18 px, half again their first size (12 px on a 1 px line; Jon: "The 
  arrows are so tiny as to be illegible, they need to be much bigger"; 
  24/30/36 was tried first and, seen live, "should be font size smaller 
  at each setting"), and the three Aa steps carry symbol sizes 18/24/30 
  and strokes 2/2.5/3 from the same stored setting (`LINK_SIZE_STEPS`); dashes 
  scale too (`8 5` at 2 px). The arrow is now our own `<marker>` like 
  the diamond and circle (`userSpaceOnUse`, so the size is in canvas 
  px): React Flow's arrowhead fills a quarter of its box, so at the 
  same box it would be a third the diamond's size. 
  **Next's dev-tools badge is off** (`devIndicators: false` in 
  `next.config.ts`): the "N" button sat bottom-left on top of those 
  corner controls and swallowed their clicks ("I have no idea what this 
  thing is, but it's in the way"). Five nullable TEXT columns on `Edge` (`startMarker`, 
  `endMarker`, `lineStyle`, `sourceHandle`, `targetHandle`); null draws 
  exactly as before, so every existing link on every site is unchanged. 
  **Attachment points and reconnect:** every waypoint has twelve points, 
  three per side at 20/50/80%, ids `top-left, top, top-right, 
  bottom-left, bottom, bottom-right, left-top, left, left-bottom, 
  right-top, right, right-bottom`; invisible until you hover the 
  waypoint or are drawing or reattaching a link. The map runs in React 
  Flow's *loose* connection mode with one source handle per point (two 
  stacked handles of opposite types would make a drop exactly on the 
  dot fail: React Flow takes the element under the pointer), plus one 
  target-typed `left` handle underneath, so a link with no stored 
  points still runs right-middle → left-middle. Hover or select a link 
  and its two end grips show (blue); drag one onto any point of any 
  waypoint and the link snaps there, label and other end unchanged, 
  saved through `PUT` with both points recorded (new links record 
  theirs too). Dropped on empty canvas it snaps back: detaching never 
  deletes. A self-loop or a duplicate (same two waypoints, same way 
  round, also when drawing a new link or reversing) is refused with a 
  message in the red banner and the link snaps back. **Reconnect, 
  restyle, rename and Reverse are not undoable** (drag or click back); 
  Delete still is. **Owner's step before the next release to `stable`:** 
  run the new migration on every Turso database per "Applying a schema 
  migration to production"; the columns are nullable, so `stable` sites 
  on the old code keep working on the new schema meanwhile. The 
  symbols' suggested meanings are in the ontology section (a 
  convention, not enforced). Asked for on the Bram Studio map, to tell 
  *uses* from *feeds* from *alternative to* at a glance. Covered by 
  `tests/link-panel.spec.ts`, `tests/link-style.spec.ts` and 
  `tests/link-reconnect.spec.ts` (the drag tests also in WebKit, Bram's 
  pane) ✅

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

- **The panel floats over the map** (Dec 9; `CognitiveToursApp.tsx`, 
  `WaypointGraph.tsx`). About this waypoint / About this link was a 
  384 px column beside the map in the same flex row, so opening it took 
  that width from the canvas: the map reflowed and the camera re-fitted 
  on every click and collapse, and in a tour each step could shift the 
  whole picture. Jon, Dec 9: "I don't like the waypoint panel popping 
  open to the right and squishing the diagram", asking for a modal. 
  **An overlay, not the modal he first asked for:** during a tour the 
  panel shows each stop as you step, and in-place editing lives in it, so 
  a dialog that covers the map and must be dismissed at every stop would 
  get in the way of the two things the panel is for; the squish, not the 
  panel, was the problem. Now the map fills the whole row at all times 
  and the panel (same `w-96`, white, left border and shadow, `z-10` in 
  the row) is positioned absolutely over the map's right edge, full 
  height of the map area; the collapsed **Waypoints «** tab (2 rem) 
  floats the same way. The map area is `isolate`, so React Flow's own 
  z-indexes (the stop bubble, node toolbars) stay under the panel, and 
  the `fixed z-40/z-50` modals stay above it. Opening, closing or 
  collapsing never changes the canvas's size, and never re-fits the 
  camera. **The camera treats the covered strip as covered** 
  (`panelCovered` prop, 384 open / 32 collapsed, read through a ref so a 
  toggle leaves the camera where it is): every fit uses the visible 
  width, measured from the canvas's left edge, and stop, search and 
  new-waypoint focus aim `covered / (2 × zoom)` to the right of the 
  target so it lands mid-way across the uncovered part; the "fifth above 
  the middle" rule for the bubble is unchanged, and Show whole tour pads 
  the right by at least half a bubble (216 px) so a rightmost stop's 
  bubble controls aren't under the panel. The top-right **+ Add 
  Waypoint** and search box, the bottom-centre selection bar, the two 
  delete-confirmation overlays and the tour title row's centring all 
  shift left by the covered width. No dimming: the panel is opaque and 
  simply hides the strip under it. **Clicking away closes it** (Jon, 
  Dec 9: "When I click away from a box, I would like the waypoint panel 
  to stay closed, not to show me the introductory pane"): a click on 
  empty canvas, Escape with a link or a waypoint selected outside a tour 
  (in a tour Escape still exits the tour, and clearing a link there keeps 
  the panel with its Resume tour), and 
  deleting the selected waypoint (outside a tour; in a tour the next stop 
  takes its place) all collapse the panel to its **Waypoints «** tab 
  instead of showing the "Getting oriented" text, which is still there 
  when you click the tab with nothing selected; the first load still 
  opens on it. Selecting a waypoint or link, and switching tours, expand 
  the panel as before. Panel content, in-place editing, collapse, the 
  link panel and the markdown view (which still replaces the map) are 
  otherwise unchanged. Covered by `tests/floating-panel.spec.ts` and 
  `tests/link-panel.spec.ts` ✅ (Dec 10: superseded on this instance by 
  the waypoint dialog; the panel, its tab and `panelCovered` are gone 
  and `tests/floating-panel.spec.ts` became `tests/waypoint-dialog.spec.ts`. 
  See "A tour is read by clicking".)

- **The whole tour stays in frame; emphasis moves** (Dec 9; 
  `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). Until now the camera 
  followed the stop (Oct 20) and the Dec 7 bubble put it a fifth above 
  the middle: on a wide map every Next was a cut from one close-up to 
  another, and the path walked never accumulated. Jon, Dec 9, on a 
  2,500 px Bram Studio pipeline: "it zooms in on a waypoint and then you 
  kind of jump around to another zoomed in waypoint and lose the big 
  picture." Studio's agent, on the same screenshot: "Each stop is a 
  close-up with no establishing shot... The map holds still; only 
  emphasis moves." **This reverses two owner decisions for this 
  instance**, Oct 20's camera-follows-the-stop and the Dec 7 centring. 
  On Dec 9 both were kept behind a toggle in the bubble (**Follow the 
  stop** / **Whole tour**, remembered per browser in localStorage 
  `cognitiveTours.tourView`), so the owner could see the two readings 
  side by side; her maps are smaller than the pipeline where the 
  close-ups broke down. **On Dec 10 the toggle and the follow view were 
  removed** (Jon: "get rid of the follow the stop button"): the whole 
  tour is the only view, the bubble's top row is **Stop N of M** alone, 
  `TourView` and the localStorage key are gone from `WaypointGraph.tsx` 
  (a browser that stored `follow` is simply not read), and the two 
  readings now sit side by side only in git history (commit `68b761e` 
  has both). The app no longer has `tourOverview`. **The whole tour:** 
  selecting a tour, and Resume, fit every stop once (the existing fit, 
  into the part of the map not under the panel, with the right padding 
  for a rightmost stop's bubble) and the map then holds still. Next and 
  Prev move the camera only if the new stop, with room for its bubble 
  (the bubble's measured height plus its 22 px offset below the stop, 
  200 px either side of its centre, a 16 px margin), is outside the 
  visible part of the canvas; then it pans the least distance on each 
  axis that brings it in, at the same zoom, animated 400 ms. A pan or 
  zoom by hand is never undone by a step (a step that isn't out of view 
  does nothing). (Until Dec 10, **Follow the stop** was the Oct 20 
  behaviour, unchanged: each stop centred at zoom 1.0 to 1.5, lifted 
  for the bubble, other stops at 85%.) **Emphasis:** the 
  current stop keeps its ring and 1.2× scale; stops already visited 
  stay at full strength (the trail); stops not yet reached sit at 60%; 
  non-tour waypoints at 20% as before. **The path is drawn:** the 
  link between each pair of consecutive stops walked so far 
  (either way round) is the trail, class `ct-trail`, half again as 
  thick, with its label; the link from the current stop to the next is 
  the bridge, class `ct-bridge`, in the narrative's amber (`#d97706`, 
  line and end symbols: a second, amber set of the three `<marker>` 
  definitions), so the bubble's bridge sentence and the line it is about 
  match; links between non-consecutive stops now dim (`ct-dimmed`) like 
  non-tour links. Where two consecutive stops have no link, a dotted 
  amber **guide** is drawn for the tour only: synthetic React Flow edges 
  `tour-guide-<i>`, class `ct-guide` (plus `ct-bridge` for the current 
  pair), never in the data or saved, not selectable, reconnectable or 
  deletable, no pointer events, and ignored by the link handlers 
  (`isGuideEdgeId`). The app passes `tourStepIndex` (the current stop's 
  index, also while suspended) for the trail. A search still takes over 
  the spotlight. **The tour header is one line** (Jon, Dec 9: "The tour 
  description is showing up valuable screen real estate. Our mechanism 
  for doing this kind of thing in Bram and Bram Studio is to put a 
  little eye in a circle icon next to the title. And it opens up into a 
  modal that has the description."): the name (text-lg, truncated with 
  a title tooltip) and, when the tour has a description, a round 
  **About this tour** button (lucide `Eye`, `data-testid 
  tour-description-button`) opening a `role="dialog"` labelled by the 
  tour name, "Tour description" and the text, with Close; Escape closes 
  it and never exits the tour (capture phase, as the skills panel), and 
  a click on the backdrop closes it. The description no longer renders 
  inline; the markdown view's "Tour Description:" is unchanged. (Dec 10: 
  on a site with `NEXT_PUBLIC_MINIMAL_MAP=true` the eye is not rendered; 
  see "A minimal map".) The 
  eye-icon → modal pattern is meant to be reused elsewhere. The Intro's 
  "Step through a tour" still rings the bubble. Covered by 
  `tests/tour-overview.spec.ts` and `tests/tour-bubble.spec.ts` ✅ 
  (Dec 10: superseded in part on this instance: the fit, trail, bridge, 
  guide and least-pan step stay, but no stop opens on select, the 60 % 
  fade of unreached stops is gone, and stepping is the dialog's 
  Prev/Next; `tests/tour-bubble.spec.ts` became `tests/tour-dialog.spec.ts`. 
  See "A tour is read by clicking".) (Dec 11: the dotted amber guide is 
  gone; where consecutive stops have no link nothing is drawn. See "The 
  door is a member of its diagram".)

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

- **A tour is read by clicking; the map stays whole** (Dec 10; 
  `app/components/WaypointDialog.tsx` new, `WaypointGraph.tsx`, 
  `CognitiveToursApp.tsx`, `WaypointDetail.tsx`, `TourBar.tsx`, 
  `StartHere.tsx`). Jon, Dec 10, on a screenshot of the launch: "in the 
  opening view the highlighted waypoint is unreadable and the popup too 
  prominent. we should see the whole map with all waypoints legible, the 
  tour waypoints clearly demarcated, and step 1 of the tour clearly 
  demarcated within the tour with a Start Here arrow-shaped button 
  pointing to the step 1 waypoint. clicking a waypoint opens its model 
  with small prev / next buttons that say next/prev and carry their 
  titles as hovers. Every waypoint on the tour should be randomly 
  accessible with a click. no need for an exit tour button, clicking 
  outside any waypoint leaves the tour highlighted, the just-exited 
  waypoint specially marked, all other waypoints randomly accessible 
  with a click, and tour-switching available as always from the 
  dropdown." ("model" read as *modal*.) **The map during a tour:** every 
  waypoint keeps full opacity and its colours; each stop has an amber 
  border (`ring-2 ring-amber-500`) and a numbered badge at its top-left 
  corner (`data-testid="stop-badge"`, `aria-label="Stop N"`; the node 
  carries `data-tour-stop="N"`), so stops can be found by number as 
  well as by name; the trail, the amber bridge and the dotted guide are 
  as they were, and non-tour links keep `ct-dimmed`. Selecting a tour 
  (the selector, the launch, the Intro) fits the whole tour and opens 
  no stop: a **Start here** button shaped as a right-pointing arrow 
  (React Flow `NodeToolbar` on stop 1, position left, amber, 
  `data-testid="start-here-arrow"`, `data-start-here="tour-controls"`) 
  is the only control on the map, and it goes once any stop has been 
  opened in that visit to the tour (`tourVisited`). (Dec 10, later: the 
  arrow is gone; under the same flag stop 1 itself glows, and the fit's 
  left padding for the arrow went with it; see "A minimal map".) **A click opens the 
  waypoint's card** (`WaypointDialog`: `role="dialog"` labelled by the 
  waypoint's label, `data-testid="waypoint-dialog"`), holding what the 
  panel held: the type chip, label, description and Notes editable in 
  place, file links, **Edit** and **Delete**; a click on a link opens 
  **About this link** in the same shell. **First built as a centred 
  560 px modal over a faint backdrop and replaced the same day** (Jon, 
  Dec 10: "the modal hides most of the diagram. it should open smaller, 
  with expanders to grow as needed for details and optional info") by a 
  **compact card docked in the map area's bottom-right corner, with no 
  backdrop**: 380 px wide (`CARD_WIDTH`), 16 px in from the right and 
  bottom edges of the `isolate` map area (`position: absolute`, 
  `z-[15]`: above the canvas, its corner controls and React Flow's own 
  layers, under the map's z-20 confirmation overlays and the fixed 
  z-40/z-50 form and dialogs), growing downward to at most 85 % of the 
  map area's height and scrolling inside after that. Top to bottom: the 
  header row (**Stop N of M**, **Prev**, **Next**, **×**; only **×** 
  for a waypoint outside the tour or a link; since Dec 11, 
  `card-close-inline`, a card that isn't a stop has no header row and its 
  × sits on the body's first line, beside the type chip or "About this 
  link": "The X doesn't need to take up its own row"), the type chip and label, 
  for a stop with a narrative the narrative in amber 
  (`docent-narrative-bar`, now above the sections: the tour's words are 
  what the card is for), then three **expanders** (buttons with 
  `aria-expanded` and a chevron, not native `<details>`, so their state 
  can be controlled): **Description** (`section-description`; open by 
  default only when there is no narrative to show), **Notes** 
  (`section-notes`; the old fold, closed by default; `waypoint-notes` is 
  the notes text) and **More** (`section-more`; the Linked artifact 
  block with Copy path / Open in VS Code / View on GitHub and their 
  setup prompts, **Edit** and **Delete**; closed by default). Open or 
  closed is **remembered per browser** in localStorage 
  `cognitiveTours.cardSections` (JSON `{description?, notes?, more?}`, 
  `useCardSections` in `WaypointDetail.tsx`): a stored value overrides 
  the default, only a toggle by the user stores one, so a reader who 
  opens Description keeps it open at the next stop and after a reload. 
  In-place editing of description and notes happens inside their 
  sections (a section stays open while its field is being edited); the 
  "Save your changes?" guard and the red-halo clearing on focus are 
  unchanged. A link's card hosts `LinkDetail` unchanged. **What no 
  backdrop implies:** the map stays clickable around the card, so 
  clicking another waypoint swaps the card (the 250 ms single-click 
  grace below still applies, since a card over the waypoint would 
  otherwise take a double-click's second click), clicking empty canvas 
  closes it (the pane click goes through `closeDialog`, so the stop just 
  read keeps its dashed mark; the batch selection clears as before), and 
  a stop can sit *under* the card: the least-pan step rule treats the 
  card's footprint as covered (`coveredRef` on `WaypointGraph`, the 
  card's measured rect), so Next or Prev onto a covered stop pans the 
  shorter way, left of the card or above it, to clear it. The card is 
  clear of the bottom-centre selection bar at 1100 px and wider (below 
  that it wins) and of the top-right + Add Waypoint and search. The 
  whole-tour fit's left padding for the Start here arrow is kept. When the waypoint is a stop of the active 
  tour the header reads **Stop N of M** (`dialog-stop-count`) with 
  **Prev** and **Next** (`dialog-prev` / `dialog-next`; each carries the 
  neighbouring stop's label as its `title`; disabled at the ends), and 
  the narrative sits below the description in the narrative's amber 
  (`docent-narrative-bar`). Prev and Next swap the dialog to the 
  neighbour, make it the current stop (heavy ring, 1.2×, 
  `data-current-stop`) and pan the map only if it is off screen (the 
  least-pan rule, now keyed on the open stop). **Closing** (Escape, a click 
  on empty canvas, the Close ×) leaves the tour active and the map untouched; 
  the stop just closed gets a dashed amber outline ("where you left 
  off": `lastReadStopId`, `data-last-read="true"`; the trail is drawn 
  up to it) that moves when another stop is closed, and the selection 
  clears. The dialog's Escape (capture phase) yields to any other dialog 
  or alertdialog, to a text box, the edit form, the tour editor and the 
  "Save your changes?" question; that question still comes before Prev, 
  Next, close or another selection with an unsaved in-place edit. **Two 
  things a click had to learn:** a single click opens the card after 
  250 ms (`CLICK_OPEN_DELAY`), which a double-click cancels, or a card 
  opened over the waypoint would take the second click and double-click 
  to edit (Nov 4) would never fire; and a ⌘/Ctrl-click only adds to the batch 
  selection. The search box selects (spotlight and ring) without 
  opening a dialog over itself (`onSelectWaypoint(id, open)`), and a 
  link is selected only by a click on it (`onEdgeClick`), since React 
  Flow also selects the links inside a box selection, which used to 
  reach `onEdgesChange`. Closing also clears React Flow's own node 
  selection for the closed waypoint, so a closed stop shows its dashed 
  ring and not a blue selected one. **Gone:** `StopBubble` / 
  `TourBubble`, the floating panel and its **Waypoints «** tab, 
  `panelCollapsed`, `PANEL_COVERED` / `panelCovered` (the camera uses 
  the whole canvas again), `tourSuspended` and **Resume tour**, the 
  "Getting oriented" text (the canvas's **+ Add Waypoint** and the Intro 
  cover orientation), the **Exit tour** pill (`topbar-exit-tour`; the 
  selector's "None (show full map)" ends a tour), Escape-exits-tour, 
  and the `panelCollapsed` option on `selectTour`. The Intro's "Step 
  through a tour" rings the arrow and its words changed to match. 
  Markdown view, data, API and schema, the search spotlight, batch 
  selection, make-room, the red halos, undo and the link panel's 
  contents are unchanged. **What it reverses, for this instance** (each 
  kept readable in git history, both readings recorded here): the 
  May 23 tour-focus dimming of non-tour waypoints to 20 % (owner); the 
  Oct 21 Exit-everywhere pill (owner); the Dec 7 speech bubble (owner, 
  chosen from mockups); the Dec 9 "an overlay, not the modal he first 
  asked for" (mine: the objection was a dialog dismissed at every stop, 
  which Prev/Next inside it answers); and July's Escape-exits-tour. 
  Covered by `tests/tour-dialog.spec.ts` and 
  `tests/waypoint-dialog.spec.ts` (replacing `tests/tour-bubble.spec.ts` 
  and `tests/floating-panel.spec.ts`; the card's corner, width, section 
  defaults, remembered state across Next and a reload, and the 
  canvas-click close), with `tests/tour-overview.spec.ts`, 
  `edit-in-place`, `link-panel`, `basic`, `start-here` and `new-halo` 
  updated; tests that reach Edit, Delete or a file link open **More** 
  first (`tests/undo.spec.ts` still needs that one line) ✅

- **Diagrams: the data and API** (Dec 10, `diagrams-schema-and-api`; 
  `prisma/schema.prisma`, migration `20261210120000_add_diagrams`, 
  `app/lib/types.ts`, `db-mappers.ts`, `app/api/diagrams/`, the waypoint, 
  edge and tour routes, the reset and restore scripts). A site was one flat 
  map. Jon, Dec 10, on the 26-box, 39-link Bram Studio map: "a diagram like 
  the above is not legible with zooming and if the ui expects zoom and pan 
  for basic use it fails." The plan is a tree of linked **diagrams**, each 
  at most about fifteen boxes, with **door** waypoints that open the diagram 
  below. **This changes the owner's one-map-per-site model**, which the 
  Dec 9 hand-over left as her call; this instance went ahead because its 
  own map had already outgrown one screen at a scale where labels read. 
  Data and API only: a new `Diagram` table (`id`, `name`, `createdAt`); 
  `Waypoint.diagramId` (not null, default `d-map`) and 
  `Waypoint.opensDiagramId` (nullable: the door); `Tour.diagramId` (not 
  null, default `d-map`). The migration creates the one diagram every site 
  already has, `d-map` "Map", and the defaults point every existing 
  waypoint and tour at it, so old code keeps working on the new schema 
  (as the Dec 9 Edge columns did). **Invariants:** every `diagramId` names 
  a diagram (`GET /api/data` inserts `d-map` on read if a database has 
  waypoints but no `Diagram` row, e.g. a dev.db synced with `db push` or an 
  old restore); a door never opens its own diagram (400); `d-map` can't be 
  deleted, nor a diagram that still holds waypoints or tours (400; a 
  delete clears `opensDiagramId` on every door that opened it); a link's two 
  ends must be on one diagram (`POST /api/edges` and an ends change through 
  `PUT` give 400 otherwise); every stop must be on its tour's diagram (400 
  naming the stop). **The stranded-link rule:** moving a waypoint to 
  another diagram (`PUT` with `diagramId`) is allowed even with links; a 
  link whose ends end up on different diagrams is kept in the data and 
  drawn on no diagram (the client draws only links with both ends present; 
  Dec 10, later: drawn as a stub standing for the other end, see "The 
  child is the parent box opened" below), 
  so a rebuild through the API can move waypoints in any order and the 
  links reappear as their ends arrive. **Reads:** `/api/data` adds 
  `diagrams: [{id, name, createdAt}]`, each waypoint carries `diagramId` 
  and `opensDiagramId`, each tour `diagramId`. **Writes** (passcode-checked 
  like the other eight): `POST /api/diagrams {id?, name}` → 201; 
  `PUT /api/diagrams/<id> {name}`; `DELETE /api/diagrams/<id>`; 
  `POST`/`PUT /api/waypoints` accept `diagramId` (default `d-map`, 400 if 
  unknown) and `opensDiagramId` (null to clear); `POST`/`PUT /api/tours` 
  accept `diagramId`. Backups now include `diagrams`; the seed, restore and 
  nightly-reset code writes diagrams first and takes `diagramId ?? 'd-map'`, 
  so every existing backup (and `demo-canonical.json`, unchanged) still 
  loads as one Map. The plugin skills write waypoints without a diagram, so 
  they land on Map; teaching them diagrams is later. **Owner's step before 
  the next release to `stable`:** run the new migration on every Turso 
  database per "Applying a schema migration to production", the same 
  procedure as Dec 9; the columns have defaults, so `stable` sites on the 
  old code keep working on the new schema meanwhile. Covered by 
  `tests/diagrams-api.spec.ts` ✅

- **Diagram navigation: one diagram at a time, doors, breadcrumb and the 
  URL** (Dec 10, `diagram-navigation`; `CognitiveToursApp.tsx`, 
  `WaypointGraph.tsx`, `WaypointDialog.tsx`, `TourBar.tsx`, 
  `app/lib/project.ts`). The app shows **one diagram**: its waypoints, the 
  links with both ends on it, and (until `doors-and-tours-per-diagram`, 
  later the same day: since then its own tours only) every tour of 
  the site. The first load opens the root `d-map`, or the diagram named in 
  the URL as **`?d=<id>`**; an unknown or deleted id falls back to the root 
  and is taken out of the URL (`history.replaceState`). Every descent or 
  ascent pushes `?d=` (`history.pushState`, which Next's router integrates), 
  so the browser's **Back goes up**, Forward comes back down, and a reload 
  lands where you were; the come-back-to-the-tab refresh keeps the diagram 
  (one deleted elsewhere falls back to the root). Entering a diagram fits 
  it to the window: the graph is keyed on the diagram id, so it remounts 
  and React Flow's first fit runs, which is the legibility rule in practice 
  (a diagram is sized to read without zooming). **Doors:** a waypoint whose 
  `opensDiagramId` names a diagram showed a small corner marker, lucide 
  `ArrowDownRight` in a round amber badge at its bottom-right 
  (`data-testid="door-marker"`, `aria-label="Opens <name>"`; the stop 
  number keeps the top-left) **until later on Dec 10, when the marker was 
  removed** (`feature-diagrams` feedback: "get rid of orange/white 
  arrows"; a door is told by its card's door row and by what a 
  double-click does), and its card's header gets an amber **Open 
  <diagram name>** button (`dialog-open-diagram`) that descends (the 
  whole door row went later on Dec 10 too; see the third round of 
  `feature-diagrams` below); a 
  waypoint that isn't a door has no door row. Double-click is still edit 
  (until later the same day: since `minimal-map` Part A a double-click on 
  a door descends and on anything else does nothing; see "Double-click 
  descends; a plain breadcrumb trail"). 
  **The breadcrumb row** (`data-testid="breadcrumb"`, a `nav` labelled 
  "Diagrams") sits in the row above the map where the tour title sits 
  (`tour-header`; the tour's name and its eye icon take the middle of that 
  row during a tour): an **↑ Up** control (`breadcrumb-up`, disabled on 
  the root; gone since `minimal-map` Part A, later the same day: the 
  ancestors' names are the way up) then each diagram's name from the 
  root, `›`-separated, as a 
  button that goes up to it (`breadcrumb-item`), the current diagram last 
  and bold (`breadcrumb-current`, `aria-current="page"`). The row shows 
  when the site has more than one diagram or a tour is running; a 
  one-diagram site with no tour gives the map the room, as before. **The 
  path** is the one descended (`diagramPathIds`); on a reload or deep link 
  it is computed from the first door that opens each diagram up to the 
  root (`diagramPathTo` in `project.ts`; a diagram no door opens, or a 
  cycle, sits under the root so Up always has somewhere to go). Going up, 
  or Back, lands with **the door you came through selected** (blue ring, 
  remembered per child this page view; else the first door on that 
  diagram that opens it) and its card closed. **The rest follows the 
  diagram shown:** + Add Waypoint creates on it (the client now sends 
  `diagramId`; the fallback placement uses the diagram's own extent); a 
  new tour from + New Tour belongs to it and the stop picker offers its 
  waypoints; search, the type filters, the selection bar, undo and 
  make-room work within it (make-room and the zoom-to-new run only for 
  new waypoints on the diagram shown; the rest wait for theirs); 
  **Export full map** exports the diagram shown, headed `# <name>: 
  <project>` and named after it (the root's export is unchanged), and the 
  button's tooltip says which; the Markdown view is unchanged. **Selecting 
  a tour of another diagram goes to that diagram first**, and a diagram 
  change ends a tour whose stops are elsewhere (a tour of the destination 
  stays) — **two interim rules, replaced later the same day by 
  `doors-and-tours-per-diagram` (below):** the selector lists only the 
  diagram shown's tours, so selecting one never changes diagram, and any 
  diagram change ends the active tour; the search clears on a change, the 
  filters stay. Open on a tour (`NEXT_PUBLIC_OPEN_ON_TOUR`) was skipped 
  when the URL named a diagram, so a deep link landed where it points — 
  **also replaced:** it now opens on that diagram's own tour, if it has 
  one. An empty child diagram reads 
  "Nothing on this diagram yet" with Add first waypoint, without the 
  first-tours card (that's for an empty site). Links, the link panel, the 
  red halos, batch delete and the data model are unchanged; links are 
  drawn only with both ends present. **Not in this item:** making doors 
  or diagrams from the UI (`door-authoring`: for now through the API, as 
  the test does) and per-diagram tours (`tours-per-diagram`) — both done 
  later the same day as one item, `doors-and-tours-per-diagram`, below; a 
  whole-site export. Covered by `tests/diagrams.spec.ts` (the marker; Open, the 
  breadcrumb's two names, Up with the door selected; the `?d=` deep link, 
  reload, Back and Forward; the unknown-id fallback; create-on-diagram and 
  the export's title) ✅

- **Doors and tours from the app: a door from the waypoint form, rename 
  and delete a diagram from the breadcrumb, and a tour belongs to its 
  diagram** (Dec 10, `doors-and-tours-per-diagram`, one item merging the 
  drafts `door-authoring` and `tours-per-diagram`; `WaypointForm.tsx`, 
  `CognitiveToursApp.tsx`, `WaypointDialog.tsx`, `TourBar.tsx`, 
  `app/lib/project.ts`, `app/lib/tour-markdown.ts`). After `89ae5a8` a 
  site was a tree of diagrams the app walked, but doors and diagrams 
  existed only if made through the API, and tours were site-wide: the 
  **Tour:** dropdown listed every tour wherever its stops lived, + New 
  Tour created on the root, the editor's stop picker offered every 
  waypoint, and the Intro and the open-on-tour launch picked the site's 
  first tour wherever it was. **A door from the form:** the waypoint form 
  (create and edit) has **Opens a diagram**: *None*, each diagram of the 
  site except the waypoint's own, and *New diagram…*, which reveals a 
  name box prefilled with the title and following it until edited (the 
  operation box and the diagram below it are usually the same thing). 
  Saving with *New diagram…* creates the diagram first 
  (`POST /api/diagrams`, `createDiagram`), then saves the waypoint with 
  `opensDiagramId`; if the diagram can't be created the waypoint is saved 
  without the new door (an edited waypoint keeps the door it had) and the 
  red banner says so. *None* clears the door and leaves the diagram in 
  place. **Not a second `<select>`:** it is a button 
  (`opens-diagram-select`, its choice in `opens-diagram-value`) that 
  opens an inline `role="listbox"` of `role="option"`s, with the name box 
  `new-diagram-name`: `tests/basic.spec.ts` finds the Type select as the 
  form's one `select` sixteen times, and a list in the flow can't be 
  clipped by the form's scrolling body. **Rename in place:** click the 
  current name in the breadcrumb (or the menu's **Rename diagram**) and a 
  text box takes its place (`diagram-name-input`, Save 
  `diagram-rename-save`, Cancel `diagram-rename-cancel`; Enter saves, 
  Escape cancels, and neither reaches the card or the tour), 
  `PUT /api/diagrams/<id>`, optimistic with rollback like `updateEdge` 
  (`renameDiagram`); the root too, so "Map" can become "Overview". The 
  breadcrumb row shows only with more than one diagram (or a tour 
  running), so a one-diagram site renames its root once a second diagram 
  exists; acceptable for now. **Delete diagram** in a small menu on the 
  current diagram ("⋯", `diagram-menu-button` → `diagram-menu` with 
  `diagram-rename` and `diagram-delete`): the server refuses the root and 
  a diagram that still holds waypoints or tours (400) and its reason goes 
  in the red banner (`apiFetch` now returns the `Response` and throws an 
  `ApiError` carrying the server's `error`); on success the app lands on 
  the parent with the door that opened the diagram selected 
  (`deleteDiagram` calls `goToDiagram` while the door still opens it), 
  and that door stops being a door, as the server did. **Where the menu 
  lives:** the breadcrumb is drawn by `WaypointGraph.tsx`, which this 
  item could not edit, so `DiagramMenu` in `CognitiveToursApp.tsx` is 
  rendered into the breadcrumb's `nav` through `createPortal`, the nav 
  found by a `MutationObserver` on the map area (the graph remounts per 
  diagram); the click on the name is a listener on that nav. **It must 
  be one instance, never keyed per diagram:** unmounting a component 
  whose portal targets a subtree deleted in the same commit left the old 
  diagram's whole DOM in the document (two breadcrumbs, two sets of 
  nodes), found by the tests; it resets its menu and rename state when 
  the nav changes instead. A `breadcrumbMenu` ReactNode prop on 
  `WaypointGraph` would be the straight way; a follow-up. **The door's 
  card** had a door row under the header (`dialog-door-row`): **Opens: 
  <name>** (`dialog-opens`), **Open** (`dialog-open-diagram`, which read 
  "Open <name>" until now) and, for a door that is a stop of the tour, 
  **Continue in <name>** (`dialog-continue-in`), which descends and, if 
  the child has exactly one tour, starts it at stop 1 with the card open 
  (`continueThrough`); otherwise it just descends. Going Up afterwards 
  doesn't resume the parent's tour (a later item if wanted). **Removed 
  later on Dec 10** (`feature-diagrams`, third round; Jon: "get rid of 
  the second row that begins with--Opens:"): the row, its four testids, 
  `DialogDoor`, the `door` prop and `continueThrough` are gone, a 
  double-click on the door is the way down, and the Continue in test 
  went with it. **A tour 
  belongs to its diagram:** the **Tour:** dropdown lists the current 
  diagram's tours only (`diagramTours`), the empty choice reads **None 
  (show this diagram)**, and when tours exist elsewhere a greyed, 
  unselectable line says so ("3 tours on other diagrams", 
  `tours-elsewhere`); + New Tour creates on the diagram shown 
  (`diagramId` sent) and the editor's stop picker offers only its 
  waypoints (alphabetical, as before); selecting a tour never changes 
  diagram, and descending or ascending ends the active tour (a tour 
  moved off the diagram by a teammate ends on the next refresh; since 
  Dec 11 a diagram change no longer ends a tour, see "A tour can cross 
  diagrams"). **Replaced Dec 11** (`tours-menu-and-label-size` Part A): the 
  selector and the Tours menu list every tour of the site, grouped by home 
  diagram; the greyed `tours-elsewhere` line is gone. 
  `pickStartHereTourId(tours, name, diagramId)` takes the diagram's 
  tours, so `NEXT_PUBLIC_START_HERE_TOUR`, the Intro and the open-on-tour 
  launch apply to the root on launch and to a child when deep-linked to 
  it; the Intro's tour steps show only when the diagram has tours. 
  **Markdown view and exports** title a tour off the root with its 
  diagram's name, "<diagram>: <tour>" (`tourTitle` in 
  `tour-markdown.ts`; the file is named the same way), like Export full 
  map's "<diagram>: <project>"; the root's are unchanged. **What it 
  replaces** (the Dec 10 interim rules in "Diagram navigation", marked 
  there): selecting a tour of another diagram no longer goes there first 
  (nothing elsewhere is listed), and the launch is no longer skipped when 
  the URL names a diagram (it opens on that diagram's tour). Unchanged: 
  the data, API and schema, the door marker, the breadcrumb's Up and 
  path, `?d=`, the link panel, undo, make-room, the red halos. Covered by 
  `tests/diagrams.spec.ts` (the form makes a door and a new diagram, 
  Open lands on it empty, None clears the door; rename by click and by 
  menu, Escape and Enter, the root too; delete refused while non-empty, 
  allowed when empty, landing on the parent with the door selected (the 
  root's refusal is in `tests/diagrams-api.spec.ts`); the scoped dropdown 
  and the counted rest, the picker, 
  the titled markdown view and export, Up ending the tour; Continue in 
  with one child tour and with two, until that test went with the row), `tests/start-here.spec.ts` (the 
  Intro on a deep-linked child selects the child's tour and stays there) 
  and `tests/tour-dialog.spec.ts` (the empty choice; the tour's name, 
  not the whole row, leaves on None, since the row holds the breadcrumb 
  whenever the site has other diagrams) ✅

- **Double-click descends; a plain breadcrumb trail** (Dec 10, 
  `minimal-map` Part A, built in its own worktree alongside Parts B and C 
  under one authorization; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). 
  Since Nov 4 a double-click on a waypoint opened the edit form. Jon, 
  Dec 10, on a screenshot of the form opened on New project: "I don't 
  want double clicking new podcast to open an edit waypoint dialogue... 
  when I double click on Make screencast, I should open into that 
  subtree... with the option to go back up. Let's just do that much." 
  **A double-click on a door descends** into the diagram it opens, 
  exactly as the card's **Open** does: the graph's `onNodeDoubleClick` 
  calls the app's `descendThrough` (the prop is now `onDescendThrough`, 
  was `onEditWaypoint`; `editWaypointById` is gone), the one function 
  behind Open, so the URL (`?d=`), the breadcrumb path, the fit on entry 
  and the door selected on the way back up are the same. **A double-click 
  on any other waypoint does nothing:** no edit form, and no card either, 
  because the 250 ms single-click grace is unchanged (a single click 
  opens the card; a double-click cancels it; `descendThrough` already 
  returned for a waypoint with no `opensDiagramId`). **Edit** stays under 
  the card's **More**; in-place editing is unchanged. **Going up is a 
  bog-standard breadcrumb trail** (Jon: "I don't want an up arrow. I want 
  a bog-standard breadcrumb trail"): the **↑ Up** control 
  (`breadcrumb-up`, and the `ArrowUp` import) is gone; the row reads 
  `Overview › Podcast`, each ancestor a blue, link-styled button that 
  goes to it (`breadcrumb-item`, title "Go to <name>"), the current 
  diagram last in bold and not a link (`breadcrumb-current`, still a 
  `span` with `aria-current="page"`); on the root the row is its one name. 
  The browser's Back still goes up. The `nav` (`breadcrumb`) and the three 
  testids are unchanged, so `DiagramMenu`'s portal and its click-to-rename 
  on `breadcrumb-current` work as before, and the row still shows only 
  with more than one diagram or a tour running. Unchanged: data, API, the 
  door marker, the card's door row and Continue in (all three gone 
  later on Dec 10), `?d=`, the 
  single-click grace. Covered by `tests/diagrams.spec.ts` ("double-click 
  on a door descends; on any other waypoint it does nothing", with a 
  person-style double-click as in basic.spec; every former Up click is 
  now the ancestor's `breadcrumb-item`; the door-from-the-form test 
  reaches Edit through the card's More, since a double-click on a door 
  would descend) and `tests/basic.spec.ts` ("double-click on a waypoint 
  without a door does nothing; Edit is under More", replacing the Nov 4 
  test; the no-zoom check stays). **Left for the merge, outside this 
  part's files:** `tests/waypoint-dialog.spec.ts` ("A double-click still 
  opens the edit form", the first dialog test) and `tests/new-halo.spec.ts` 
  (the halo test's `waypoint.dblclick()`) still double-click to open the 
  form and need the card's More → Edit instead ✅

- **"New to you only" in the filter panel** (Nov 10; `TourBar.tsx`). 
  A checkbox at the top of the panel, "New to you only (N)", shows 
  only the waypoints with a red halo (new to this browser and not yet 
  described, or just created by you) and hides the rest, the way type 
  filters do; edges between two shown waypoints stay. It combines with 
  the type checkboxes, counts toward the Filter button's badge, is 
  greyed out when N is 0, unticks itself when the last halo clears, 
  and resets when a tour is loaded. Asked for after a suggest-waypoint 
  batch was hard to find on a 60+ waypoint map; chosen over dimming 
  the rest (that's what search does). Covered by 
  `tests/new-halo.spec.ts` ✅

- **The map refreshes when you come back to the tab** (Nov 11; 
  `CognitiveToursApp.tsx`, `app/lib/seen.ts`). On `visibilitychange` 
  or window `focus`, at most every 5 s, it quietly reloads `/api/data`, 
  so what a suggest skill (run in the terminal) or a teammate added 
  appears without a page reload, with its red halo, and the map makes 
  room around it as on load (`arrivedAfterLoad` in `useSeen`). Nothing 
  changes if the data is the same. It skips while a form, the tour 
  editor or a dialog is open, a save is in flight (`pendingWrites` in 
  `apiFetch`) or a drag hasn't saved, and tries again on the next 
  return. Selection, the active tour, the camera and filters stay; a 
  selected waypoint or active tour deleted elsewhere falls back to 
  none; undo entries for waypoints or links re-created elsewhere are 
  dropped. Asked for after running the 0.2.x skills ("I need to 
  refresh manually right?"); chosen over polling (requests on all 19 
  sites, and mostly other people's edits). Covered by 
  `tests/new-halo.spec.ts` ✅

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

- **Edit tour asks before losing work** (Dec 7; `TourBar.tsx`). 
  **Delete tour** asks first ("Delete the tour "X" and its N stop 
  narratives? This can't be undone.", Keep tour / Delete), since a 
  tour delete can't be undone. **Cancel or Escape** with unsaved 
  changes (name, description, author, stops, order or narratives) asks 
  "Discard your changes?" (Keep editing / Discard); with no changes it 
  closes at once. Escape on the question means keep editing, and never 
  leaves an active tour. Asked for so students on the shared team sites 
  can't lose a tour with one click; split out of the Worklist's 
  `edit-tour-experience`. Covered by `tests/basic.spec.ts` ✅

- **The current stop speaks in a speech bubble on the map, and one 
  panel says what it is** (Dec 7; `StopBubble` in `WaypointGraph.tsx`, 
  React Flow's `NodeToolbar`, so it follows the stop but stays a 
  readable size at any zoom). The bubble, under the stop, holds the 
  tour's stepping controls: **Stop N of M** and **Show whole tour** / **Back to 
  stop** along the top; the stop's narrative (amber), or with none a 
  plain grey bubble, "More about this stop in the panel →" ("Last stop. 
  More about it in the panel →" on the last); then **← Prev**, **Next: 
  <next stop's label> →** (on the last stop, a grey **End tour** 
  instead; the top bar's Exit stays red). Hidden while the tour is suspended and while a search has 
  matches; it stays in Show whole tour. The camera's stop focus puts the 
  stop a fifth of the view above the middle, to leave room for it. 
  (Since Dec 9 the whole tour is the default and the centring belonged 
  to the follow view; since Dec 10 the toggle is gone and the top row 
  is the stop count alone; see "The whole tour stays in frame".) 
  **The Tour Controls panel is gone:** the one right-hand panel 
  (`WaypointDetail.tsx`) is headed **About this waypoint** whenever it 
  shows one, stays open during a tour showing the current stop, in 
  larger type for projecting, its **Notes** folded until clicked, with **Edit** and **Delete** right after its text and links. 
  **+ Add Waypoint** is on the map (and in the panel only while nothing 
  is selected). **Exit tour** is in the top bar, after Markdown View, throughout a 
  tour (the bubble offers End tour only at the last stop: an Exit on 
  every stop cluttered it). 
  Start here's "Step through a tour" rings the bubble. Chosen Dec 3 from 
  the reading-layout mockups (option 6) and reshaped while trying it on 
  Dec 7. Covered by `tests/tour-bubble.spec.ts` ✅
  **Clicking the current stop** (Dec 7) opens the panel on it even if 
  you'd collapsed the panel, and resumes the tour if it was suspended; 
  clicking any waypoint opens the panel. Covered by 
  `tests/tour-bubble.spec.ts` ✅ (Dec 10: superseded on this instance: 
  the bubble, the Exit tour pill, suspend/Resume and the panel are gone; 
  a click opens the waypoint's dialog, with Stop N of M, Prev and Next 
  for a stop; `tests/tour-bubble.spec.ts` became 
  `tests/tour-dialog.spec.ts`. See "A tour is read by clicking".)

- **Edit a waypoint's words in place, in the panel** (Dec 7; 
  `WaypointDetail.tsx`). Click the description (or **+ Add a 
  description**), or the opened Notes (or **+ Add notes**), and it 
  becomes a text box there, with Save / Cancel; ⌘/Ctrl-Enter saves, 
  Escape cancels and never leaves a tour. It saves only that field 
  (`PUT /api/waypoints/<id>`, via `updateWaypoint`). Clicking into the 
  description clears the red halo, as in the form. Moving on with 
  unsaved text (Next, Prev, another waypoint, another tour, Exit tour, 
  Escape) asks "Save your changes?" (Keep editing / Discard / Save). The 
  panel is remounted per waypoint (`key`), so an edit never carries 
  over. Label, type and file path stay in the **Edit** form. Tour 
  narratives in the bubble are not editable in place yet: that's 
  Worklist `edit-in-place`, after `tour-save-conflict-warning`. Covered 
  by `tests/edit-in-place.spec.ts` ✅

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

- **The child is the parent box opened; links that leave a diagram are 
  stubs; a Product type** (Dec 10, `feature-diagrams`; 
  `WaypointGraph.tsx`, `CognitiveToursApp.tsx`, `app/lib/types.ts`, 
  `waypoint-colors.ts`, `waypoint-icons.tsx`, `TourBar.tsx`). After 
  `f452619` a child diagram showed only the waypoints filed on it: the 
  door that opened it was not in it, so the Podcast diagram was ten 
  operations with nothing saying what they were inside, and a link whose 
  other end was on another diagram was kept in the data and drawn 
  nowhere. Jon, Dec 10: "Our introductory view is going to be initially 
  the green box and the two purple boxes. The green box is going to be a 
  new type called product. And what we are calling goals in purple boxes 
  are going to be features... Each of the purple boxes, when double 
  clicked, will expand to show the items that are connected below them." 
  And: "fill the canvas with a nested diagram... double clicking purple 
  yields a nested diagram that looks like what we see here, but will have 
  more we'll add later." This item builds rules 2 and 3 of ADR 009 
  (`docs/adr/009-nested-diagrams.md`, from the review of SHriMP, leveled 
  DFDs, IDEF0 and C4); rules 1, 4 and 5 are the Dec 10 items above. 
  **The frame box** (rule 2, "the child is the parent box opened"): the 
  waypoint whose `opensDiagramId` is the diagram shown is drawn in it as 
  the same waypoint, not a copy (one React Flow node per id; it is not 
  otherwise on this diagram), `data-testid="frame-box"`, 
  `data-frame-box="true"`: its type chip and label under a heavier dark 
  border (`border-[3px] !border-slate-700`), centred above 
  the diagram's waypoints (x at the mean centre of the waypoints, its top 
  160 px above the topmost, from React Flow's measured sizes; recomputed 
  as waypoints load or move), `draggable: false` and `connectable: 
  false`, its position never saved (the graph drops position changes for 
  it, so a drag on it never PUTs). Its links to waypoints in the diagram 
  now have both ends present and are drawn, so the needs' "reached 
  through" links to the Podcast feature appear. A single click opens its 
  card as for any waypoint, without the door row (it opens the diagram 
  you are in); **a double-click on it goes up** to the breadcrumb's 
  parent through `onGoToDiagram`, the ancestor link's handler, so the 
  door comes back selected. It belongs to the parent's data: 
  `diagramWaypoints` doesn't include it, so the stop picker, Export full 
  map, the batch selection and make-room leave it out, and a tour's 
  stops are the tour's own. Of several doors opening one diagram, the 
  one on the breadcrumb's parent, else the first (`frameWaypoint`). The 
  root, which nothing opens, has none. **Stubs** (rule 3, "balance 
  across the boundary"): a link with exactly one end on the diagram 
  shown, the other on another diagram and not the frame box, is drawn to 
  a stub: a view-only node `stub-<waypointId>` (`isStubId`, like 
  `isGuideEdgeId`; never in the data), `data-testid="external-stub"`, 
  small and grey (`bg-slate-100 border-slate-300 text-slate-600`), the 
  external waypoint's label (`external-stub-label`, cut at 40 
  characters) and in smaller type "On <diagram>" 
  (`external-stub-diagram`); one per external waypoint however many 
  links reach it; a row 160 px below the bottommost waypoint, left to 
  right by the x of their inside ends, 200 px apart; `draggable`, 
  `selectable` and `connectable` false. The link keeps its label and is 
  dimmed (`ct-dimmed`); its end on the stub can't be dragged elsewhere 
  (the stub has one hidden handle, and the stored attachment point at 
  that end is dropped). A click on a stub shows a small card at the 
  canvas's top-left (`stub-card`: type, label, "On <diagram>", **Go** 
  `stub-go`, ✕; Escape or a canvas click closes it; nothing editable); 
  **a double-click on a stub, or Go, travels** to that waypoint's 
  diagram with it selected and no card open (`travelTo` → `goToDiagram` 
  with a new `selectId` option; `?d=` pushed; the breadcrumb path is 
  the one descended if the diagram is on it, else computed from doors). 
  An external whose inside ends are all filtered out has no stub, and 
  its links aren't drawn. **One link is no stub:** from a door here to a 
  waypoint inside the diagram it opens (the needs' links to the Podcast 
  feature, seen from the root). That is the child's own link, drawn 
  there to its frame box; a stub under each door for every inner 
  waypoint would fill the root Jon wants at three boxes. The app splits the links (`diagramEdges` and 
  `externals` in `CognitiveToursApp.tsx`); the graph rewrites a stub 
  end's node id and guards every handler (position changes, drag end, 
  connect, reconnect, click, double-click) so a stub id never reaches 
  the API. The `/api/data` shape and the server's stranded-link rule are 
  unchanged: this is rendering. **Product** (`'Product'` after Goal in 
  `WAYPOINT_TYPES`): the thing being made, the root of a map; fuchsia 
  (`bg-fuchsia-200 border-fuchsia-600 text-fuchsia-950`; emerald, a shade 
  apart from Feature's light green, for the first round that day), lucide 
  `Package`, in the Intent Layer 
  preset; the form's type list, the filter panel and its legend follow 
  `WAYPOINT_TYPES`. No schema change (the type is a string). 
  **Unchanged:** data, API and schema, the breadcrumb, 
  `?d=`, the card, the tour path, the link panel (a frame link's Reverse 
  or reconnect is refused by the server as a link across diagrams and 
  rolls back; until Dec 11: see "The door is a member of its diagram"), undo, make-room, the red halos, the markdown view. 
  **Not here:** the draft's part 4, rebuilding the Studio map to the new 
  shape (data, through the API; the orchestrator's); teaching the plugin 
  skills the Product type. Covered by `tests/diagrams.spec.ts` (the 
  frame box with the door's label, type and link, no marker, above the 
  waypoints; one stub naming the root waypoint and "On Map", below, its 
  link dimmed with its label; neither in + New Tour's picker nor in 
  Export full map; a drag on the frame makes no PUT and moves nothing; 
  the stub's card; double-click on the frame goes up; double-click on 
  the stub lands on the root with the waypoint selected) ✅ 
  (Dec 11: stubs replaced by chips; see "Links that leave a diagram are 
  chips".) 
  **Second round, from feedback on the applied item** (Dec 10, three 
  screenshots; Jon: "make product a different color from feature. get 
  rid of orange/white arrows. make waypoint title editable. get rid of 
  podcast pipeline whatever that is and the ghosts in the podcast view. 
  make a create waypoint feature accessed from a new icon above the 
  stack. roll it all into this item."). **Product is fuchsia** 
  (`bg-fuchsia-200 border-fuchsia-600 text-fuchsia-950`): emerald sat too 
  close to Feature's light green beside it on a root. **The door badge is 
  gone** (`door-marker`, the amber round `ArrowDownRight`, and the node 
  data's `opensDiagram` and the graph's `diagramName` prop that fed it): 
  a door is told by what a double-click does and by the frame box inside; 
  `tests/diagrams.spec.ts` now asserts the marker's absence and read the 
  card's door row (`dialog-opens`) instead, until the third round below 
  removed the row (Dec 11: the marker came back, much softer; see "Soft 
  door arrows"). **The title is editable in 
  place** (`WaypointDetail.tsx`): (Since Dec 11, `title-textarea`, the title edits in a wrapping, auto-growing text area; Enter still saves and a pasted line break saves as a space. Jon: "I often write long titles and it's awkward without multiple lines.") the card's `h2` 
  (`data-testid="waypoint-label"`) becomes a one-line box on click 
  (`label-input`, `edit-label` around it, Save / Cancel; Enter saves, 
  Escape cancels and never leaves a tour, the text areas' capture-phase 
  pattern), whitespace-only is refused (Save disabled, Enter inert), it 
  saves only `label` through the same `onSaveField` → `updateWaypoint` 
  path (`PUT /api/waypoints/<id>`), and the "Save your changes?" guard 
  covers it like description and notes (one `editing` state for the three 
  fields); while editing, an `sr-only` `h2` keeps `waypoint-dialog-title` 
  so the card stays labelled. The frame box's card is the same waypoint, 
  so its title edits too. **A New waypoint icon above the stack** 
  (`WaypointGraph.tsx`): a round white 26 px button, lucide `SquarePlus`, 
  `data-testid="create-waypoint"`, title and `aria-label` "New waypoint", 
  above React Flow's bottom-left controls (+ − fit lock) and the Aa 
  button; one `Panel` holds both (the `Controls` panel is made a static 
  flex child, `!static !m-0`), so they stack at one left edge. It opens 
  the same create form as the top-right **+ Add Waypoint** 
  (`onAddWaypointClick`), so the waypoint lands on the current diagram at 
  the last click, else the cursor, else mid-view, and it renders on every 
  site, a minimal map included, where it is the only way to add (the 
  top-right button stays hidden there). **Data, not code:** the parked 
  "Podcast pipeline" diagram, its ten operations, five models and its 
  tour were deleted through the API (a copy is in the session 
  scratchpad, `studio-before-pipeline-delete-*.json`); the 20 links the 
  waypoint deletes left dangling were removed by hand, since a waypoint 
  delete does not remove its links from the bulk load (noted; the 
  stranded links were the "ghosts"). With no link leaving Podcast there 
  are no stubs; the stub rendering stays for when one does. Covered by 
  `tests/edit-in-place.spec.ts` (title: Escape restores, blank refused, 
  Enter saves, the node and a reload follow), `tests/basic.spec.ts` (the 
  icon sits above the Aa button at its left edge, opens the form, and the 
  saved waypoint is on the map) and the updated `tests/diagrams.spec.ts` ✅ 
  **Third round, from feedback on the card** (Dec 10; Jon: "I don't 
  know what that thing is in the yellow and orange box, but it can go 
  away for now. In its place, editable description. Which is not 
  collapsed. And then two collapsed items, notes and more. Actually for 
  now, get rid of notes and we can bring them back if needed. in this 
  view, get rid of the second row that begins with--Opens:"). **On 
  every site, the card's door row is gone** (`WaypointDialog.tsx`): the 
  "Opens: <name>" row with **Open** and **Continue in <name>**, its 
  testids `dialog-door-row`, `dialog-opens`, `dialog-open-diagram` and 
  `dialog-continue-in`, the `DialogDoor` type and `door` prop, and 
  `continueThrough` in `CognitiveToursApp.tsx` (built earlier the same 
  day, with no user yet); `descendThrough` stays, a double-click on the 
  door is the one way down, and the card's header is **Stop N of M**, 
  **Prev**, **Next** and **×** alone. **Under `MINIMAL_MAP` only** 
  (`WaypointDetail.tsx`): the yellow box was the stop's docent narrative 
  from Edit tour, and the card now shows no narrative bar 
  (`docent-narrative-bar`), the **Description** always open and editable 
  in place under a static heading (`section-description` stays on it, 
  with no button, `aria-expanded` or chevron; "+ Add a description" as 
  before), no **Notes** section at all, and **More** as before 
  (collapsed by default, remembered; Edit and Delete under it). With the 
  setting off the card is unchanged (narrative, Description expander 
  with its no-narrative default, Notes, More), so the owner's docent 
  mode and the suite are untouched; `useCardSections` is unchanged and 
  simply bypassed for the description on a minimal map. Tests: 
  `tests/diagrams.spec.ts` descends by the person-style double-click 
  wherever it used the row, asserts the row's absence on a door's card 
  and a plain one's, and the "Continue in" test is removed (a one-line 
  comment says why); `tests/tour-dialog.spec.ts` used none of the 
  testids, so it is unchanged. The on-state has no Playwright test (the 
  suite's single `.env.test` can't set it); it was checked in a headless 
  browser against a scratch copy with `NEXT_PUBLIC_MINIMAL_MAP=true` and 
  `NEXT_PUBLIC_OPEN_ON_TOUR=true`: on stop 1 and, after Next, stop 2 of 
  the first tour the card reads Stop N of 6 with Prev and Next, has no 
  narrative bar and no door row, shows a static Description heading (a 
  `div`, no `aria-expanded`, no chevron) with the text, no Notes 
  section, More present and collapsed, and the in-place editor opens on 
  a click; no page errors. One thing seen on the way, pre-existing and 
  the same with the setting off: with a stop just clicked on the map, 
  the first Escape in the description's text box is sometimes swallowed 
  before React sees it (the window's capture listeners fire, the bubble 
  ones don't; the second Escape cancels): the graph's capture-phase 
  Escape that clears a selection (`WaypointGraph.tsx`) takes it while 
  the clicked stop is still React Flow's selected node; not touched 
  here. ✅

- **A Tours menu on the map, and a tour's stops defined from the card** 
  (Dec 10, `tour-icon`; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`, 
  `WaypointDetail.tsx`). On a minimal map (`NEXT_PUBLIC_MINIMAL_MAP=true`) 
  the header is the title alone, so the **Tour:** selector, **+ New Tour** 
  and **Edit tour** are not rendered, and with them the editor popup 
  `TourBar.tsx` owns: a diagram showed the one tour the launch picked, 
  and nothing on the page could make a tour, add a stop or switch tours. 
  Jon, Dec 10, after the card feedback: "I just don't know now how we 
  define a tour." The New waypoint icon above the bottom-left stack 
  (`030871c`) is the pattern: one small control on the map for a thing 
  the minimal map hid; the Dec 9 draft `tour-as-canvas` (never built; 
  "blank slate it so that I can define a tour through what we have 
  here") had put **Add as stop** and **Remove from tour** on the waypoint 
  panel, and the card is now where the panel was. **The Tours icon:** 
  under New waypoint in the stack, the same round white 26 px button, 
  lucide `Route`, `data-testid="tour-menu"`, title and `aria-label` 
  "Tours". It opens a small white menu anchored above it 
  (`tour-menu-popover`, `role="menu"`): the current diagram's tours 
  (`diagramTours`, alphabetical as the selector lists them), each a 
  `role="menuitemradio"` row (`tour-menu-item`, with `data-tour-id`) 
  that selects it exactly as the selector does (`selectTour`: the 
  whole-tour fit, no stop open, stop 1 glowing), the active one with a 
  check; **None (show this diagram)** ends the tour; with no tours on 
  the diagram the list is the line "No tours on this diagram yet". 
  **New tour** (`tour-menu-new`) reveals a one-line name box in the menu 
  (`tour-menu-name`, focused); Enter, or **Create** (`tour-menu-create`), 
  creates a tour of the current diagram with that name and no stops 
  (`createTour` with `description ''`, `stops []`; it now returns the 
  new id, so `createTourFromMenu` can `selectTour` it at once) and 
  closes the menu; Escape or a blank name cancels the box and the menu 
  stays. No `window.prompt`. **Delete tour** (`tour-menu-delete`, red, 
  only while a tour is active) asks first in the Dec 7 wording ("Delete 
  the tour "X" and its N stop narratives? This can't be undone.", Keep 
  tour / Delete; `tour-delete-question`, an alertdialog over the map 
  like the batch delete's; the string is repeated in the graph, since 
  `TourBar.tsx` is untouched), then `deleteTour`, which already ends the 
  tour. Escape closes the menu (capture phase, so it never reaches 
  anything that could leave a tour; with the name box open the first 
  Escape cancels the name and the next closes the menu; with the 
  question open it keeps the tour); a click anywhere else closes it 
  (capture-phase `pointerdown`, the filter panel's pattern, since React 
  Flow stops `mousedown` bubbling from the canvas). The graph takes 
  `tours`, `activeTourId`, `onSelectTour` (through `guardPanelEdit`, as 
  the selector), `onCreateTour(name)` and `onDeleteTour`, the app's 
  existing handlers, plus `onTourMenuOpenChange`: the card's own 
  capture-phase Escape yields only to dialogs, alertdialogs and text 
  boxes, so the app adds "the Tours menu is open" to its `escapeBlocked`, 
  or one Escape would close the card and the menu together. **Stops are 
  defined from the card** (`WaypointDetail.tsx`, under **More**, before 
  Edit and Delete): while a tour is active, a waypoint of this diagram 
  that is not a stop shows **Add to tour** (`add-to-tour`), which appends 
  it as the last stop (`updateTour` with every other stop and its 
  narrative resent unchanged, since a tour PUT replaces the whole stop 
  list) and the card's header turns into **Stop N of M** with Prev and 
  Next (the stop is the open one, so stop 1's glow goes as if it had 
  been clicked); a stop shows **Remove from tour** (`remove-from-tour`), 
  which drops it, asking first only if it has a narrative ("Remove this 
  stop and its narrative?", Keep / Remove; `remove-stop-question`); the 
  tour stays active, as after a single delete of the current stop, and 
  the card stays open on the waypoint, now not a stop, with Add to tour 
  back (the smallest reading of "the tour moves on": the waypoint is 
  still there to read or re-add). A new tour's stops are in the order 
  you click them. Neither button appears with no tour active, on a 
  link's card, or on the frame box (the parent's waypoint: the server 
  would refuse the stop, 400); the app computes `tourMembership: 'add' 
  | 'remove' | null` and passes it with the two handlers, and 
  `WaypointDetail` renders only. **The New waypoint icon is lucide 
  `SquareDashed`**, an empty box about to be filled, in place of 
  `SquarePlus`, a plus in a box directly above React Flow's zoom-in plus 
  (Jon, Dec 10: "new waypoint needs a different icon than + which is 
  taken by zoom in"); testid, title and behaviour unchanged. **Shown on 
  every site**, like the New waypoint icon: with the setting off the 
  header's selector, + New Tour and Edit tour keep working as before, 
  and the menu and the two card buttons are a second way to the same 
  state. Seen on the way, and left as is: the whole-tour fit is keyed on 
  the stop list, so on a site without `MINIMAL_MAP` each Add to tour 
  refits the camera to the tour's stops (on a minimal map the whole 
  diagram is fitted, so nothing moves). Also seen, and fixed on Dec 11 
  (`new-diagram-and-close-refit` Part A, below): Add to tour, like Prev 
  and Next, left the earlier waypoint in React Flow's box selection, so 
  a phantom "2 waypoints selected" bar appeared. **Unchanged:** `TourBar.tsx` and 
  its editor popup (name, description, author, narratives and reordering 
  stay there, to be woven into the minimal map in later rounds), data, 
  API and schema, the markdown view, undo, the link panel, the red 
  halos. Covered by `tests/basic.spec.ts` ("the Tours menu": the icon 
  under New waypoint at the stack's left edge; the menu lists the same 
  tours as the selector and selects one; the check, Escape and the 
  canvas click close it without ending the tour; None ends it; New tour 
  with a name creates and selects an empty tour of the root, Escape and 
  a blank name cancel the box; Add to tour on two waypoints gives Stop 1 
  of 1 then Stop 2 of 2 in the clicked order with numbered badges; 
  Remove from tour drops one without a question, and asks for a narrated 
  stop; Delete tour asks and deletes) and `tests/diagrams.spec.ts` (the 
  menu lists only the current diagram's tours, as the selector does, and 
  selecting one stays on the child; no Add to tour on the frame box, 
  while a waypoint of the diagram gets it) ✅

- **Closing the card refits the diagram on a minimal map; no phantom 
  selection bar** (Dec 11, `new-diagram-and-close-refit` Part A, built in 
  its own worktree alongside Part B, the New diagram icon, under one 
  authorization; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). Two 
  things seen on Jon's minimal-map instance after `tour-icon`. **The 
  refit:** a step onto a stop that was off screen or under the card pans 
  the least distance to clear it (the Dec 9–10 rule), and nothing ever 
  panned back, so after a few steps the diagram sat scrolled partly out 
  of view with the card closed ("nothing refits when the card closes, so 
  the step pans leave the diagram scrolled out of view"). Now 
  `WaypointGraph` takes a `fitRequest: number` prop and the fit effect 
  (the one keyed on `tourKey`, `currentMatchId` and `filterState`) has it 
  among its dependencies, so each change runs the same fit as a tour 
  selection: on a minimal map the whole diagram with the 8 % padding, 
  elsewhere the tour's stops or the diagram. `closeDialog` in the app 
  bumps it when `MINIMAL_MAP` is on, after the dialog state is cleared, 
  so Escape, the × and a click on empty canvas all refit, animated 
  400 ms. **With the setting off nothing changes:** the counter never 
  moves, so a hand pan or zoom is never undone by a close, as it is never 
  undone by a step. **The bar:** Prev, Next and Add to tour change the 
  open waypoint without a click on the map, so React Flow never heard 
  that the earlier one was deselected; it stayed in the graph's 
  `multiSelected` set and, with the new one, made a batch of two, so the 
  bottom-centre bar read "2 waypoints selected" after every step. The 
  `prevSelectedRef` effect now drops the previous waypoint from 
  `multiSelected` on every change of `selectedWaypointId`, not only when 
  it becomes null (the Dec 9 close case). A ⌘/Ctrl-click and a 
  shift-drag never change `selectedWaypointId`, so a real 
  multi-selection is untouched and the bar still appears for it. 
  **Unchanged:** data, API and schema, the least-pan step rule itself, 
  the whole-tour fit's padding, the card, batch delete and its undo, the 
  Tours menu, `TourBar.tsx`. Covered by `tests/tour-dialog.spec.ts` 
  ("Prev, Next and Add to tour leave one waypoint selected: no selection 
  bar; a ⌘-click still shows it"; the refit itself has no Playwright 
  test, since the suite's single `.env.test` can't set `MINIMAL_MAP`; it 
  was checked in a headless browser against a scratch copy with both 
  settings on) ✅
- **A New diagram icon in the stack** (Dec 11, 
  `new-diagram-and-close-refit` Part B, built in its own worktree 
  alongside Part A under one authorization; `WaypointGraph.tsx`, 
  `CognitiveToursApp.tsx`). Until now the only way to make a diagram was 
  a waypoint form's **Opens a diagram**, three clicks deep. Jon, Dec 11: 
  "delegate both of these in parallel according to the pattern that 
  we've been developing today." **The icon:** between New waypoint and 
  Tours in the bottom-left stack, the same round white 26 px button, 
  lucide `Boxes`, `data-testid="create-diagram"`, title and `aria-label` 
  "New diagram". It opens a small popover anchored above it 
  (`create-diagram-popover`, a `role="dialog"` labelled "New diagram"): a 
  one-line **Name** box (`diagram-name`, focused), a **Type** select for 
  the door (`diagram-door-type`, the waypoint types, default Feature) and 
  **Create** (`diagram-create`). Enter or Create creates; Escape or a 
  blank name cancels (capture phase, so it never leaves a tour); a click 
  anywhere else closes it (capture-phase `pointerdown`, the Tours menu's 
  pattern). **Why a dialog, not a menu:** the card's own Escape yields to 
  any other `role="dialog"`, so the app needn't be told the popover is 
  open the way `onTourMenuOpenChange` tells it about the Tours menu; one 
  prop, `onCreateDiagram(name, type)`, is all the graph takes. **Create 
  makes three things in order** (`createDiagramWithDoor` in the app, 
  built from what exists): the diagram (`createDiagram`, 
  `POST /api/diagrams`); a waypoint on the current diagram with that 
  label and type, no description and `opensDiagramId` the new id, placed 
  by the New waypoint rule (the last click, else the cursor, else 
  mid-view, with make-room; `placementRef`), through `createWaypoint`, 
  **which now resolves with the new id once the server has it** (null if 
  it refused; the form still calls it without waiting); then it descends 
  through the new door (`descendThrough`, read through a ref since the 
  callback's closure predates the waypoint it just made), so the URL, the 
  breadcrumb and the door selected on the way back are as for a 
  double-click. If the diagram can't be created nothing else happens and 
  the red banner says so; if the door can't be saved the diagram is 
  deleted again (`DELETE /api/diagrams/<id>`) and the banner says so. The 
  new door glows red on the parent until it has a description; the active 
  tour ended on the descent, as on any diagram change, until Dec 11 
  ("A tour can cross diagrams"). 
  `createDiagramWithDoor` sits after `createWaypoint`, not right after 
  `createDiagram` as drafted, because it lists `createWaypoint` among its 
  dependencies and that is declared between the two. **An empty diagram 
  shows its frame box:** until now a diagram with no waypoints of its own 
  returned the plain "Nothing on this diagram yet" screen before the 
  canvas mounted, so neither the frame box nor the stack existed there, 
  and the new diagram would have landed with no box and no New waypoint 
  icon. Now a diagram that has a frame (a door opens it) keeps the 
  canvas: the frame alone at the origin (the one node, so the fit centres 
  it), the hint as a `Panel` at the top centre, the breadcrumb 
  `Map › <name>` and the stack ready; the root, and a child no door 
  opens, still get the plain screen with Add first waypoint. **Shown on 
  every site**; the form's Opens a diagram stays as the way to make an 
  existing waypoint a door. Unchanged: data, API and schema, the Tours 
  menu, the card, `?d=`, undo, make-room, the red halos, the markdown 
  view. Covered by `tests/diagrams.spec.ts` (the icon between New 
  waypoint and Tours at the stack's left edge; the popover's focus, 
  default type and Create; Enter with a name and the Operation type puts 
  the diagram and its door on the server, lands on the new diagram with 
  `?d=`, both breadcrumb names, the frame box carrying name and type as 
  the only node, the hint and the New waypoint icon, no card; Back lands 
  on the root with the door selected and glowing; Escape, a blank name by 
  Enter and by Create, and a canvas click cancel and make nothing; Escape 
  during a tour closes the popover and keeps the tour) ✅

- **The door is a member of its diagram: a tour may open with it, links 
  may join it; no guide lines** (Dec 11, `frame-box-as-stop`; 
  `app/lib/db-mappers.ts`, `app/api/tours/`, `app/api/edges/`, 
  `CognitiveToursApp.tsx`, `WaypointGraph.tsx`, `TourBar.tsx`). The frame 
  box (the door that opens a diagram, drawn in it as "the parent box 
  opened", ADR 009 rule 2) was still a foreign waypoint to two server 
  rules written before it: a tour's stops had to be on its diagram, so 
  the card hid Add to tour on the frame (Jon, Dec 11, on "Cinematic 
  approach" in Screencast: "Why can't this tour start with the 
  feature?"), and a link's ends had to be on one diagram, while the 
  client's reconnect sent both ends on every reattach, so moving even an 
  attachment point on a link to the frame box was a 400 and "Failed to 
  update link." (Jon: "why are link reattachments failing"). **The 
  rule now:** the door that opens a diagram counts as one of its 
  waypoints, and nothing else from outside does. **Tours:** 
  `stopOffDiagram` accepts a stop whose waypoint is on the tour's diagram 
  *or opens it* (both tour routes select `opensDiagramId`); any other 
  outside waypoint is refused with the same message. A door that later 
  stops opening the diagram leaves its stop in the tour (not drawn, Prev 
  and Next still reach it, removable in Edit tour); accepted for now. 
  **The card:** `tourMembership` treats the frame box as a waypoint of 
  the diagram, so it offers **Add to tour** and, once a stop, **Remove 
  from tour**; **Add to tour on the frame box puts it first**, as the 
  open stop (stop 1 of N): the door is the establishing shot, and a 
  minimal map has no reordering. Every other waypoint still appends. 
  **The map:** the frame node carries the stop marks a diagram waypoint 
  does (numbered badge, amber ring, the stop-1 glow, the open stop's ring 
  and 1.2×, the dashed "left off" mark), computed the same way; its links 
  to inner stops are drawn already, so the trail and the amber bridge run 
  from it. It stays undraggable, `connectable: false` (drawing a new link 
  to it is a follow-up) and its position is never saved; the whole-tour 
  fit (setting off) includes it like any stop. **Edit tour** (sites with 
  the header): the stop picker lists the door first, as "<label> (opens 
  this diagram)", and its stop row says so (`tour-editor-door`); the app 
  passes it to `TourBar` as a separate, nullable `frameWaypoint`, so 
  Export full map still leaves it out, while **Export tour** now 
  resolves stops from the diagram's waypoints plus the door (it used the 
  diagram's waypoints only, so a door stop would have printed as its 
  id). The markdown view resolves stops from every waypoint already. 
  **Links:** one helper, `linkAcrossDiagrams(ends)` in `db-mappers.ts`, 
  for `POST /api/edges` and an ends change through `PUT`: two ends pass 
  when they are on one diagram, or one opens the diagram the other is 
  on; Reverse sends both ends and passes the same way. **A reattach 
  sends only what changed** (`onReconnect`, `LinkEndsChange`): the moved 
  end's attachment point, its waypoint only if it is another one, and 
  the fixed end's point only if it had none stored (the Dec 9 "new links 
  record theirs too" rule); never the fixed end's waypoint, so a 
  handle-only change never runs the check. `reconnectEdgeEnds` merges the 
  change over the link to check self-loops and duplicates as before. 
  **No guide lines** (Jon: "get rid of these dotted lines until we 
  figure out what they mean"): the dotted amber guide between consecutive 
  stops with no link (`tour-guide-<i>`, `ct-guide`, `isGuideEdgeId`, 
  Dec 9) is gone; there nothing is drawn, and the trail and bridge still 
  colour the links that exist (in git history from `68b761e` for when 
  the meaning is settled). **Also:** the red "new" halo is lighter (see 
  "A red halo on what's new to you"). **Every site**; no schema change. 
  **Unchanged:** stubs (another diagram's waypoint, never a stop or a 
  link end here), the Tours menu, the card's layout, `?d=`, undo, 
  make-room, the markdown view. **Not here:** drawing a new link from or 
  to the frame box (done later on Dec 11, `frame-box-links`); a "No stops yet" hint; moving Add to tour out of 
  More. Covered by `tests/diagrams-api.spec.ts` (the door accepted as a 
  stop by POST and PUT, another diagram's waypoint still refused naming 
  it; a link to the door accepted either way round, to a root waypoint 
  that is not the door refused; an end moved onto the door accepted, 
  Reverse accepted), `tests/diagrams.spec.ts` (Add to tour on the frame 
  box gives Stop 1 of 2 with the badge on the frame and the bridge from 
  it, Remove from tour clears it, a tour that opens with the door glows 
  it before it is opened; the picker lists the door first and the stop 
  row names it; a frame link's inner end reattaches and saves, and 
  Reverse saves), `tests/link-reconnect.spec.ts` (a handle-only reattach 
  sends `{targetHandle, sourceHandle}` and no waypoint), 
  `tests/tour-overview.spec.ts` and `tests/tour-dialog.spec.ts` (no 
  guide) ✅

- **A Diagrams menu in the stack** (Dec 11, `diagrams-menu` Part A; 
  `WaypointGraph.tsx`, `CognitiveToursApp.tsx`, `app/lib/project.ts`). 
  Nothing on the page listed a site's diagrams; the breadcrumb shows only 
  the path you came down. The New diagram icon's slot now holds a 
  **Diagrams** menu, built like the Tours menu: the same lucide `Boxes` 
  button (`diagram-menu-icon`, title and `aria-label` "Diagrams") opens 
  a `role="menu"` above it (`diagrams-menu-popover`) listing every 
  diagram as a tree, the root first, each child indented one step under 
  the diagram holding the first door that opens it (the `diagramPathTo` 
  rule; `diagramTree` in `project.ts`), alphabetical within a level; a 
  diagram no door opens, or one caught in a cycle, sits at the top level 
  under the root. Rows are `menuitemradio`s (`diagrams-menu-item`, 
  `data-diagram-id`, `data-depth`), the diagram shown checked. A click 
  goes there as a breadcrumb link does (`navigateTo`: `?d=` pushed, the 
  fit, an active tour ends); a click on the current one just closes the 
  menu. Below a line, **New diagram** (`diagrams-menu-new`) reveals the 
  old popover's name box, door type and Create in the menu, same testids 
  and behaviour; Escape or a blank name cancels the box and the menu 
  stays. Escape closes the menu (capture phase, never leaves a tour; the 
  first Escape cancels an open name box); a click elsewhere closes it. 
  The app counts the menu as open in the card's `escapeBlocked` 
  (`onDiagramMenuOpenChange`, the twin of `onTourMenuOpenChange`), so one 
  Escape doesn't close the card too. Rename and delete stay in the 
  breadcrumb. Every site; no data, API or schema change. Covered by 
  `tests/diagrams.spec.ts` (the icon between New waypoint and Tours; the 
  tree with a grandchild under its child, the check, travel by a row; 
  Escape and click-away during a tour; the New diagram tests now open 
  through the menu) ✅

- **A Group type, and "Door type"** (Dec 11, `diagrams-menu`; 
  `app/lib/types.ts`, `waypoint-colors.ts`, `waypoint-icons.tsx`, 
  `TourBar.tsx`, `WaypointGraph.tsx`). Jon, making a diagram called 
  "Models and their uses" from the menu: "it needs a type and I don't 
  know what the type would be"; Model was offered and turned down ("a 
  container for two other types primarily, and may contain others"). 
  **Group** is a door whose only job is to open a diagram of related 
  waypoints of any types: slate (`bg-slate-200 border-slate-500 
  text-slate-900`), lucide `Boxes` like the Diagrams menu, last in 
  `WAYPOINT_TYPES`, in the **Other** filter preset. Structural, not a 
  new idea in the ontology (see the ontology section). The menu's and 
  Make a diagram's **Type** field now reads **Door type** (default 
  Feature, unchanged). No schema change; the plugin skills don't know 
  Group yet ✅

- **Make a diagram from a selection (Dec 11, `diagrams-menu` Part B)** 
  (`WaypointGraph.tsx`, `CognitiveToursApp.tsx`). With two or more 
  waypoints selected, the selection bar reads "N waypoints selected", 
  **Make a diagram** (`selection-make-diagram`), Delete, Clear. Make a 
  diagram opens a popover above the bar (`make-diagram-popover`, a 
  `role="dialog"` labelled "Make a diagram"): **Name** 
  (`make-diagram-name`, focused), the door's **Type** 
  (`make-diagram-type`, default Feature) and **Create** 
  (`make-diagram-create`). Enter or Create makes it; Escape (capture 
  phase, keeps the selection and any tour), a blank name or a click 
  away cancels. `makeDiagramFromSelection` in the app first refuses if 
  a selected waypoint is a stop of a tour on this diagram ("<label> is 
  stop N of “<tour>”. Remove it from the tour first.", in the red 
  banner; nothing changes). Otherwise, in order: the diagram; a door to 
  it on the diagram shown, at the centre of the selection's bounding 
  box (from the graph, using measured node sizes); each selected 
  waypoint moved into the child (`PUT` with `diagramId`, positions 
  unchanged, so their layout is kept); then the descent through the 
  door, with nothing open. The waypoints leave the parent in local 
  state as the door arrives, so the door's make-room never pushes them. 
  Links are untouched: one between two moved waypoints is drawn in the 
  child; one to a waypoint left behind is a stub on each side (Dec 11: 
  stubs replaced by chips; see "Links that leave a diagram are chips"). If the 
  door can't be saved the diagram is deleted again; if a move fails the 
  moved ones stay and the banner names the rest. Not undoable. Every 
  site; no schema or API change. Covered by `tests/diagrams.spec.ts` ✅

- **Links that leave a diagram are chips, not stubs** (Dec 11, 
  `diagrams-menu`; **superseded later on Dec 11**: the chips, their lists, 
  Go and the arrival glow are gone; see "No chips: a link is drawn where 
  both its ends are"; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). Jon, 
  on an 11-box diagram with 8 cross links drawn as stubs: "These cross 
  diagram jump points are illegible" (faint dimmed labels overlapping, 
  every line crossing the diagram to a row of stubs at the bottom). Now 
  **no line and no node** stands for a link with one end on another 
  diagram: the stub nodes, their edges, the stub card and every 
  `isStubId` guard are gone. Instead each waypoint with such links 
  carries one small **chip per other diagram** on its bottom edge 
  (right-aligned, overlapping the border; white, slate border): 
  "↗ <diagram> · N", N its links to that diagram (`external-chip`, 
  `data-diagram-id`, title "Links to <diagram>"; a `nodrag nopan` 
  button, so a click neither drags, selects nor opens the card). A click 
  opens its list (`external-chip-list`, a `role="dialog"` labelled 
  "Links to <diagram>", portalled to the body and placed under the 
  chip, so it reads at any zoom): one row per link (`external-link-row`), 
  "→ <label> → <other>" when this waypoint is the source, "← <label> ← 
  <other>" when it is the target (two lines since later the same day, 
  below; no label part if empty; the other 
  label cut at 60 characters, full in its title), each with **Go** 
  (`external-go`), which travels as the stub's Go did (`travelTo`: its 
  diagram, `?d=` pushed, it selected, no card). One list at a time; a 
  second click on its chip, a click elsewhere (capture-phase 
  `pointerdown`), any pan or zoom, or Escape (capture phase, 
  `stopImmediatePropagation`, so it never reaches the card or leaves a 
  tour; the card's Escape also yields to a `role="dialog"`) closes it. 
  The app builds `externalLinks` (per waypoint here, grouped by the 
  other diagram) instead of `externals`. **Unchanged:** the door 
  exception (a link from a door here to a waypoint inside the diagram 
  it opens is the child's own, drawn there to the frame box: no chip), 
  the frame box (no chips), filtered-out waypoints (no chips), links 
  within a diagram, data, API and schema. Every site, a minimal map 
  included. Covered by `tests/diagrams.spec.ts` (the frame-box test and 
  Make a diagram now assert the chip's diagram and count on the inside 
  waypoint at both ends, no `external-stub` and no line, the list's row 
  in each direction, Escape, and Go landing with the waypoint selected) ✅ 
  **Arriving where a link leads** (Dec 11, same item; Jon, after 
  following Go: "the destinations don't look anything like what the 
  source links describe"). **The rows** read as two lines instead of 
  arrows ("← label ← box" read badly): "to <other>" when this waypoint 
  is the source, "from <other>" when it is the target ("to"/"from" in 
  slate, the label in dark grey, cut at 60 characters, full in its 
  title), then the link's label in small slate type (no second line 
  when the label is empty); Go stays at the right. **The arrival:** Go 
  passes the link it followed and the diagram it leaves 
  (`onTravelTo(otherId, { edgeId, fromDiagramId })`); the app keeps 
  `arrival` (`{ waypointId, edgeId, fromDiagramId }`, set by 
  `travelTo` through `goToDiagram`'s `arrival` option, cleared by any 
  other diagram change, Back and Forward included) and passes it to the 
  graph while that diagram is shown. There the arrived waypoint glows 
  for about 4 s with the start stop's breathing amber 
  (`ct-start-pulse`, stilled under `prefers-reduced-motion`; 
  `data-arrived="true"`), then shows the ordinary selected ring. **The 
  link at the other end:** once the fit has settled (about 650 ms, 
  retried briefly until the chip exists), the arrived waypoint's chip 
  for the diagram left opens its list on its own, through the same 
  placement as a click, with the followed row marked 
  (`data-followed="true"`, a light amber fill and ring), so the link 
  you followed is visible from this end too. Once per arrival; it 
  closes the usual ways; if that chip isn't there (filtered out), 
  nothing opens. **Where the list goes:** below its chip when it fits, 
  else above it if there is more room there, always inside the window, 
  scrolling inside when even the larger side is too short. Covered by 
  `tests/diagrams.spec.ts` (the new row wording both ways; after Go the 
  waypoint has `data-arrived`, the list for the diagram left is open on 
  its own with exactly one followed row naming the waypoint left, and 
  Escape closes it) ✅


- **The card's buttons are top-level on a minimal map** (Dec 11, 
  `card-buttons-top-level`, `05db4ca`; `WaypointDetail.tsx`). Jon, on the 
  card's opened More (Linked artifact, Copy path, the two "Set your…" 
  prompts): "get rid of this and keep the buttons top-level". Under 
  `MINIMAL_MAP` the card has no **More** expander and no Linked artifact 
  block; **Add to tour** / **Remove from tour** (during a tour), then 
  **Edit** and **Delete**, sit directly under the Description 
  (`actionButtons`). The file path is still in the data and editable in 
  the Edit form. With the setting off the card is unchanged, so the suite, 
  which reaches Edit, Delete and the file links through More, is too. No 
  test of the on-state (the suite's `.env.test` can't set it) ✅

- **A waypoint can appear on several diagrams** (Dec 11, 
  `waypoint-on-several-diagrams`; ADR 009 rule 6; `prisma/schema.prisma`, 
  migration `20261211120000_add_appearances`, `app/lib/types.ts`, 
  `db-mappers.ts`, `app/api/appearances/` new, the data, edges, tours, 
  waypoints and diagrams routes, the nightly reset, the seed and restore 
  scripts, `CognitiveToursApp.tsx`, `WaypointGraph.tsx`, 
  `WaypointDetail.tsx`). Jon, on an 11-box "Models and their uses" whose 
  operations' other links were chips: "the cross-diagram links are clever 
  but context-lossy, we need to be able to have the same waypoint seem to 
  exist natively in several diagrams if needed." **Data:** a new 
  `Appearance` table (`waypointId`, `diagramId`, `posX`, `posY`, key the 
  pair; no foreign keys, like the rest of the schema). A waypoint keeps its 
  home (`diagramId`, position); an appearance puts the *same* waypoint on 
  another diagram at that diagram's own position. Never on its home, nor 
  on the diagram it opens (it is the frame box there). **API:** 
  `/api/data` adds `appearances: [{waypointId, diagramId, position}]`; 
  `POST /api/appearances {waypointId, diagramId, position}` → 201 (400 for 
  an unknown waypoint or diagram, the home, the diagram it opens, one 
  already there, or a bad position); `PUT` and `DELETE 
  /api/appearances/<waypointId>/<diagramId>` (404 if none); all 
  passcode-checked. Deleting a waypoint deletes its appearances; moving it 
  home to, or making it the door of, a diagram it appears on drops that 
  appearance; deleting a diagram (still refused while home waypoints or 
  tours remain) drops the appearances on it. **One definition of "on a 
  diagram"**: it lives there, appears there, or opens it 
  (`diagramsOn` in `db-mappers.ts`). Links may join two waypoints that 
  share a diagram (`linkAcrossDiagrams`), a stop may be any waypoint on the 
  tour's diagram (`stopOffDiagram`), and a diagram draws every link with 
  both ends on it; chips remained only for links whose other end is on 
  neither side, until later the same day, when they went (see "No chips"). **On the map** an appearing waypoint draws exactly like one 
  that lives there (`data-appears-here="true"`, no visual mark); filters, 
  search, batch selection, make-room and tours include it; a drag saves 
  the appearance's position (`PUT /api/appearances/…`), never the home 
  one. **The card:** an **Also on** row under the title (`also-on`, 
  `also-on-item` buttons) lists its other diagrams, home first, each going 
  there with it selected; **Show on another diagram…** (`show-on-diagram`, 
  with the other action buttons: top-level on a minimal map, under More 
  otherwise) lists the diagrams it is not on and adds it to one, placed 
  right of that diagram's content; on an appearance **Delete** becomes 
  **Remove from this diagram** (`remove-appearance`), which drops the 
  appearance only (not undoable). **The selection bar** gets **Show on…** 
  (`selection-show-on`, a `show-on-popover` of the other diagrams) for 
  every selected waypoint not already there, keeping their relative 
  layout. **Make a diagram** refuses a selection holding an appearance 
  ("<label> lives on <home>. Remove it from this diagram first."); 
  **batch delete** deletes the home waypoints and removes the appearing 
  ones from this diagram, and says so; deleting at home and undo 
  (single or batch) put back the waypoint, then its appearances, then its 
  links and stops. Backups, `seed-from-backup.ts`, the restore script and 
  the demo's hourly reset carry `appearances ?? []`, so older backups load 
  unchanged (a site must have the migration before it can be restored from 
  the new SQL). **Owner's step before the next release to `stable`:** run 
  the new migration on every Turso database per "Applying a schema 
  migration to production"; it only adds a table, so `stable` sites on the 
  old code keep working meanwhile. Locally it was applied to dev.db with 
  `prisma migrate deploy`. **Known limits:** Edit tour (TourBar, sites 
  with the header) is given only the diagram's home waypoints, so its stop 
  picker doesn't offer appearing ones and an appearing stop shows by its 
  id there and in Export tour (TourBar needs a separate list of possible 
  stops); removing an appearance leaves its links and stops alone. Export 
  full map lists home waypoints only. Covered by 
  `tests/diagrams-api.spec.ts` (the routes and their refusals, links and 
  stops through an appearance, the cascades) and `tests/diagrams.spec.ts` 
  (drawn with a real line and no chip, a drag leaves home alone, a title 
  edit shows at home, Also on travels, Remove from this diagram, Show on 
  from the card, delete and undo) ✅

- **No chips: a link is drawn where both its ends are** (Dec 11, 
  `remove-link-chips`; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). Jon, 
  on "↗ Alignment · 1" under a waypoint: "get rid of the chip-style 
  links". Once a waypoint could appear on several diagrams 
  (`waypoint-on-several-diagrams`), the chip was a second, lossier way to 
  reach a link's other end. Now a link whose other end is not on the 
  diagram shown (not home there, not appearing there, not its frame box) 
  is simply not drawn there; it stays in the data and is drawn on any 
  diagram that has both ends. To see it on a diagram, **Show on…** its 
  other end there. Gone: `external-chip` and its list (`external-chip-list`, 
  `external-link-row`, `external-go`), the list's placement, the arrival 
  glow and auto-opened list (`data-arrived`, `data-followed`), the 
  `externalLinks` and `arrival` props and state. The card's **Also on** 
  (travel with the waypoint selected) stays. ADR 009 rule 3 is marked 
  replaced. Covered by `tests/diagrams.spec.ts` (a link out of a diagram 
  is drawn on neither side, no chip; the arrival test removed) ✅

- **The frame box takes links like any waypoint** (Dec 11, 
  `frame-box-links`; `WaypointGraph.tsx`). Jon, drawing a link to the 
  feature at the top of a diagram: "it is reject a link to the feature". 
  The server had accepted links to the door since `frame-box-as-stop`, but 
  the graph still made the frame node `connectable: false` and 
  `handleConnect` dropped any new link to or from it. Both are gone: its 
  attachment points show on hover, a link drawn to or from it asks for a 
  label and saves, and an existing link's end can be dragged onto it. It 
  stays undraggable and its position is never saved. Covered by 
  `tests/diagrams.spec.ts` ("a new link can be drawn to the frame box, and 
  a link's end dragged onto it") ✅

- **On a minimal map the card is the editor** (Dec 11, 
  `card-edits-on-surface`; `WaypointDetail.tsx`, `CognitiveToursApp.tsx`, 
  `WaypointForm.tsx`). Jon, on the Edit Waypoint form: "let's not need a 
  drilldown to edit, put the critical things right on the surface get rid 
  of notes and linked artifacts for now, just title, description, show on 
  another, open on." **Under `MINIMAL_MAP` only:** the card has no **Edit** 
  button; the title and description edit in place as before; the type 
  chip is a small select (`card-type`, saved at once; not on Jon's list, 
  added because without the form nothing else could change a type); a new 
  line **Opens: <diagram> / none** (`card-opens-diagram`) drops down 
  *None*, the other diagrams and *New diagram…* with a name box 
  (`card-opens-list`, `card-opens-new-name`, `card-opens-create`), saving 
  at once through the form's path (`createDiagram`, then `updateWaypoint`); 
  on the frame box it reads "Opens: this diagram" and isn't editable. Show 
  on another diagram, Add/Remove from tour and Delete stay. The New 
  waypoint form hides Notes and Linked artifact (their data passes through 
  untouched). With the setting off the card and form are unchanged. The 
  on-state has no Playwright test (the suite's `.env.test` can't set it); 
  it was checked headless against a scratch copy with the setting on ✅

- **A tour can cross diagrams** (Dec 11, `tour-across-diagrams`; 
  `db-mappers.ts`, the tour routes, `CognitiveToursApp.tsx`, 
  `WaypointGraph.tsx`, `TourBar.tsx`; ADR 009). Jon, on "Transcribe and 
  compare" on Podcast, whose stop 2 is the door to Transcription: "this 
  tour needs to continue in the diagram that opens from 2". A tour still 
  starts on, and is listed under, its own diagram (`Tour.diagramId`), but 
  **its stops may be on any diagram**: the server accepts any existing 
  waypoint as a stop (and, as always, one whose waypoint was deleted: a 
  delete leaves its stop rows so undo can restore them). **The tour survives 
  moving:** a double-click on a door, the breadcrumb, Back and Forward, 
  the Diagrams menu and Also on keep it active, and its title line stays 
  above the map; only None, another tour or deleting it ends it. **Prev 
  and Next cross for you:** onto a stop not on the diagram shown (not 
  living, appearing or framed there) they go to that stop's home diagram 
  (`?d=` pushed, so Back returns) with its card open as the current 
  stop. Each diagram marks the stops on it with their tour-wide numbers 
  (badge, rings, trail, bridge; the stop-1 glow only where stop 1 is). 
  **Add to tour** on any diagram appends to the active tour (the frame box 
  goes first only on the tour's own diagram's door). The **Tours menu** 
  lists an active tour from another diagram at the top, checked, "<name> 
  (from <diagram>)", and so does the header's Tour: selector (**replaced 
  Dec 11**: both now list every tour under its diagram, with no "(from …)"; 
  see `tours-menu-and-label-size` Part A). Known limits: 
  Export tour and the Markdown view title such a tour with the diagram 
  shown, not its own; Make a diagram still refuses a selection holding a 
  stop of a tour on this diagram, which no longer strictly matters. Edit tour and Export tour resolve stops from every 
  waypoint (Edit tour's picker still offers the diagram's own). No schema 
  change. Covered by `tests/diagrams-api.spec.ts` (a stop on another 
  diagram accepted) and `tests/diagrams.spec.ts` (Next from a door stop 
  lands in the child on the next stop, Prev returns; descending keeps the 
  tour; Add to tour in the child appends; the Tours menu's "(from …)"; 
  None ends it) ✅

- **Soft door arrows** (Dec 11, `soft-door-arrows`; `WaypointGraph.tsx`). 
  Jon, Dec 11: "There's no difference between a waypoint that opens into 
  a diagram and one that doesn't. We had arrows before. They were not 
  subtle enough." The Dec 10 amber badge is back as a quiet glyph drawn 
  inside the node: a door shows lucide `ArrowDownRight` (16 px, stroke 
  2.25; first 13 px at 1.75, then "a bit bolder and larger") in its bottom-right corner (`door-marker`, "Opens <diagram>"), 
  and the frame box shows `ArrowUpLeft` at the head of its type 
  row, centred with the type icon and name (`frame-up-marker`, "Back up 
  to <parent>"). Every stop's numbered badge moved to the top-right 
  corner to make room (Jon: "back arrows top left, numbers top right"); 
  older entries here that say top-left predate this. **The card's Prev 
  and Next are arrows in the same style** (`WaypointDialog.tsx`; lucide 
  `ArrowLeft` / `ArrowRight`, 20 px, stroke 2.75, no border, 60 % at 
  rest; accessible names still "Prev" and "Next", titles the 
  neighbours' labels), and the count reads "1 of 3" ("Stop" kept for 
  screen readers only, so `dialog-stop-count`'s text is unchanged). The node's own text colour at about 60 % opacity (45 % at first), no fill or 
  border, full strength on node hover. A click does what a double-click 
  does (descend through `onDescendThrough`; go up through `onGoToDiagram`, 
  so the door comes back selected); each is a `nodrag nopan` button that 
  stops the click, pointer-down and double-click, so no card opens and 
  nothing is selected or dragged, and `z-10` keeps it above the hover 
  attachment points. A non-door has neither glyph and the frame box never 
  the down one. Every site. Covered by `tests/diagrams.spec.ts` ✅

- **The Tours menu and the Tour: selector list every tour on the site** 
  (Dec 11, `tours-menu-and-label-size` Part A; `CognitiveToursApp.tsx`, 
  `WaypointGraph.tsx`, `TourBar.tsx`). Jon, Dec 11: "since tours can cross 
  diagrams now, I don't think we should limit the tours that we show on the 
  tours menu to the current diagram. It should be a complete list, just like 
  ... the diagrams are a complete list." Both lists are grouped under each 
  tour's home diagram (`Tour.diagramId`), in the Diagrams menu's tree order 
  (`diagramTree`), a small grey non-selectable heading per diagram in the 
  menu (`tour-menu-group`, `data-diagram-id`) and one `<optgroup>` per 
  diagram in the selector; tours alphabetical within a group; a diagram 
  with no tours has no group. The active tour is checked wherever it lives; 
  the "(from <diagram>)" label (`activeTourFrom`, `tourMenuLabel`) and the 
  greyed `tours-elsewhere` line are gone; "No tours on this diagram yet" is 
  "No tours yet", shown only when the site has none. **Selecting a tour of 
  another diagram goes there first** (`selectTourAnywhere`: `goToDiagram`, 
  `?d=` pushed so Back returns, then `selectTour`: whole fit, no stop open, 
  stop 1 glowing); since a diagram change no longer ends a tour, the tour 
  stays active. New tour still creates on the diagram shown; None and Delete 
  tour are unchanged; `pickStartHereTourId` is unchanged. No data, API or 
  schema change. Covered by `tests/diagrams.spec.ts` ✅
- **Link size follows the zoom; the Aa button is gone** (Dec 11, 
  `tours-menu-and-label-size` Part B; `WaypointGraph.tsx`). Jon: "The 
  font adjuster should be automatic and not need to exist as a button. I 
  use it to compensate for the number of objects that are on the screen. 
  It should just adapt." `LINK_SIZE_STEPS` gains a fourth step (label 20, 
  symbol 36, stroke 3.5); the graph picks the step whose label times the 
  viewport zoom is closest to about 12 px on screen, so a diagram fitted 
  near zoom 1 keeps 10 px and a crowded one fitted at 0.6 gets 20 px. It 
  is read on React Flow's `onMoveEnd` (after every fit, and after a hand 
  pan or zoom settles, never mid-gesture) and once after the initial fit 
  (`onInit`), with a 10 % hysteresis so a zoom on a band edge doesn't 
  flip. The one-frame `relabelling` dance (React Flow measures a label's 
  background only when its text changes) runs only when the step changes. 
  Gone: the button (`link-label-size`), `nextLinkLabelSize`, 
  `storedLinkLabelSize` and the localStorage key (a stored value is simply 
  not read). The canvas wrapper (`.ct-graph`) carries `data-link-size` 
  (the label px) for tests. Every site; no data, API or schema change. 
  Covered by `tests/link-style.spec.ts` (zooming out raises the size and 
  a label's font, zooming in lowers it, no Aa button; stroke and symbols 
  follow the step) and the two stack-position tests in 
  `tests/basic.spec.ts`, now anchored on React Flow's controls ✅

- **A tour's name is editable in place on the map** (Dec 11, 
  `tour-title-in-place`; `WaypointGraph.tsx`, `CognitiveToursApp.tsx`). A 
  tour's name could be changed only in Edit tour, which a minimal map 
  doesn't render, so a typo in a tour made from the Tours menu stayed. Jon: 
  "tour titles need to be editable." Click the name in the title line above 
  the map (`tour-header-name`, pointer cursor, title "Click to rename") and 
  it becomes a wrapping, auto-growing text area (`tour-name-input`, at most 
  about three lines) with **Save** (`tour-rename-save`) and **Cancel** 
  (`tour-rename-cancel`). Enter saves, Escape cancels (capture phase, so it 
  never closes the card or ends the tour); a blank name is refused (Save 
  disabled, Enter does nothing), a line break becomes a space, an unchanged 
  name just closes. The graph's new `onRenameTour(name)` is wired to 
  `updateTour(activeTourId, { name })` (optimistic, rolled back with "Failed 
  to update tour."; only the name is sent, so the stops are untouched). The 
  Tours menu, the selector and the markdown view follow. Every site; no data, 
  API or schema change. Covered by `tests/tour-overview.spec.ts` ✅

### What is NOT yet built
- File content preview in detail panel
- AI-guided waypoint creation
- Export to JSON (a tour/map export format; `/api/data` is only a raw backup)
- ~~Edge deletion via UI~~ — done Dec 9: Delete in the link panel (keyboard delete still unreliable on Mac)
- ~~Edge detail/edit panel~~ — done Dec 9: About this link (see "Links can be edited" above)
- Separate Tours tab with independent layout
- Suggest mode for waypoints, waypoint description, tours, tour description and tour stop narration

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


### Known issues
- Edge deletion via keyboard doesn't work reliably on Mac
- **Double-click means edit on a node but delete on an edge** (Nov 4) — 
  **retired Dec 9.** Double-clicking an edge used to delete it at once, 
  with no confirmation, so a double-click that missed a node by a few 
  pixels could delete an edge (undoable since Nov 10). Now a click or 
  double-click on a link opens **About this link** in the panel, and 
  Delete lives there (see "Links can be edited" in What is built).
- Some tour connections point at wrong nodes (e.g. FileType → CognitiveTourApp should point to the Waypoints feature node instead) — needs a pass to verify across all tours
- **Vercel Git connection can silently disconnect.** If pushes stop triggering deploys (commits show on `origin/main` via `git log`, but nothing new appears in Vercel's Deployments tab), check Project Settings → Git in Vercel. It may show "Connect Git" instead of a connected repo. Fix: reconnect via "Adjust GitHub App Permissions" if the repo isn't listed, then "Connect."
- **Undo for deletes only, and no multi-user conflict protection** — 
  since Nov 10, deleting a waypoint or a link can be undone (Undo toast 
  or Ctrl/⌘-Z, this page view only; since Dec 9 a batch delete from the 
  selection bar too, as one entry), but edits, moves and tour deletes 
  can't, nor (Dec 9) a link's reconnect, restyle, rename or Reverse 
  (drag or click it back), and there is no locking. With multiple users, concurrent edits 
  can overwrite each other silently. Back up /api/data before 
  collaborative sessions.
  - **Redeploy button doesn't always trigger a build.** Manually clicking "Redeploy" from the Deployments list may not produce a new deployment. Try Redeploy from inside a specific deployment's detail page instead; if that also fails, a trivial no-op commit (even via GitHub's web editor) reliably forces a fresh build.

### Small improvements (quality of life)

- Docent narrative bar hard to see in graph view — contrast/visibility 
  issue noted Session 13, needs investigation (color? size? overlap with 
  graph elements?). Need to play around with this.
  - Rename "Next" button to "Continue tour" in the Tour Controls panel 
  (Session 14, drafted from ChatGPT mockup inspiration, not yet done).


---

## The ontology (waypoint types and their meaning) - note not evaluated

Margaret-Anne's intended ontology — not fully implemented yet:

**Strategic level:**
- **Goal** — the highest level "why" (e.g. "Mitigate and repair cognitive debt") — now implemented as a type ✅
- **Product** (Dec 10) — the thing being made, the root of a map; its 
  Features sit beside it on the root diagram and each opens the diagram 
  below (see ADR 009)
- **User Need** — specific needs that support goals

**Tactical level:**
- **Feature** — capabilities of the tool, can decompose into sub-features
- **Code Component** — implementation artifacts, intended to be hierarchical (high → low level) but currently flat
- **ADR** — architectural decision records, linked to code components
- **Test** — linked to features they validate
- **Risk** — linked to features or ADRs
- **Open Question** — unresolved issues
- **Operation** (Dec 9) — a unit of runtime work with an input and an 
  output, performed by a Code Component (a script, binary or subprocess); 
  describe it as *In:*, *Out:*, *Run by:*
- **Model** (Dec 9) — a trained model an Operation uses, a downloaded 
  artifact rather than code (name, size, where it lives)
- **Data** (Dec 11) — what an Operation reads or writes: a recording, a 
  transcript, a table. Lime, lucide `Database`, in the Technical Layer 
  preset. Jon: "add a new type Data". Describe it to match Operation's 
  *In: / Out: / Run by:*, as **Where:** the table or file (e.g. `words` 
  in `projects/<name>/studio.db`); **Fields:** only the ones the story 
  turns on (e.g. id, t0/t1, text, shown, kept/cut_reason, 
  speaker_id/speaker_how), not the whole schema; **Written by / read 
  by:** which Operations touch it. Its links are labelled "writes" and 
  "reads", so when every step writes back to one store, the pipeline 
  draws as a star around it: each Operation → writes → the same Data, 
  and a tour can keep returning to it as each step adds the fields it 
  owns
- **Group** (Dec 11) — a set of waypoints of any types gathered on one 
  diagram; a door whose only job is to open it, its description saying what 
  the set has in common (first use: "Models and their uses", the Models and 
  the Operations that use them). Slate, lucide `Boxes`; in the **Other** 
  filter preset, since it can hold either layer
- **Todo** — work to be done (not yet implemented as a type)

**Intended edge semantics but not enforced:**
- Goal → motivates → User Need
- Product → offers → Feature
- User Need → supported by → Feature
- Feature → contains → Feature
- Group → contains → anything
- Feature → implemented by → Code Component
- Code Component → decomposes into → Code Component
- ADR → leads to → Code Component
- ADR → leads to → Feature (in addition to Code Component, when the ADR's 
  primary motivation is a user-facing capability rather than an 
  implementation detail)
- Test → validates → Feature
- Risk → threatens → Feature or ADR
- Operation → feeds → Operation (one's output is the next's input)
- Operation → alternative to → Operation (two ways to do the same work)
- Code Component → performs → Operation
- Operation → uses → Model
- Operation → reads → Data; Operation → writes → Data
- ADR → leads to → Operation or Model (the choice of an aligner or a 
  model is a decision)

**Suggested use of the link symbols** (Dec 9; chosen in the link panel; 
a convention, not enforced, and existing links have none):
- an **arrow at the *to* end** for the directed vocabulary above 
  (motivates, supported by, implemented by, leads to, validates, 
  threatens, performs, uses, feeds, reads, writes);
- a **diamond at the whole's end** for *contains* and *decomposes into* 
  (the Feature or Code Component that holds the parts);
- **circles at both ends** for *alternative to* (neither end leads);
- a **dashed line** for a tentative or questioned link.

**Not done**
- **SDR as waypoint type** — Social Decision Records (team/social decisions, 
  analogous to ADRs) may warrant their own type. See Open Question waypoint 
  added June 29. Reference: Team Topologies post by Vanessa Formicola. May not do this.

**Note from tour review (June 16):** not every true relationship needs a graph edge. Some relationships are better expressed in a waypoint's own description/notes than as a separate edge — especially when an edge would point backward through an otherwise linear tour sequence and create a confusing visual knot. Edges are for the map; not every map fact needs to become a tour beat.

**Note on dual-layer types (Session 13 July 7):** ADR and Test both legitimately 
belong to more than one Triple Debt layer (Intent and Technical). This 
isn't an inconsistency, it reflects that these two types sit at the seam 
between why something was built and how it was built. See Layer filter 
presets in "What is built and working" for the concrete implementation.

**Caution:** any file resolving TURSO_DATABASE_URL vs DATABASE_URL must check NODE_ENV explicitly, never just "if Turso var is present," since that variable is always present in .env.
---

## Key decisions made (not in Spec Kit)

- **Not a code analysis tool** — manual curation is intentional. The act of
  creating waypoints and tours IS the cognitive debt repair.
- **Tours you create yourself** are more valuable than prepackaged ones.
  Someone else's tours give the appearance of understanding, not the real thing.
- **AI as scaffold, not substitute** — AI helps you capture your understanding,
  it doesn't generate understanding for you. **Where the line sits (Nov 7):**
  the suggest skills do the clerical part (creating waypoints, links and
  tour stops, in small batches the user approves, placed beside related
  waypoints); the user writes the understanding (descriptions, tour
  descriptions, stop narratives) in the app, with help only on request.
  first-tours is the one skill that writes the understanding too, marked
  as drafted. A setting for where this line sits is parked (Worklist
  `skill-help-slider`), as is authorship marking (`author-and-edited-by`).
- **Not a knowledge graph** — knowledge graphs are about information retrieval.
  Cognitive Tours is about understanding construction. The graph is a scaffold,
  not a deliverable.
- **Web app, not VS Code extension** — tool-agnostic, shareable URL. VS Code
  link is provided as a convenience but the tool doesn't require VS Code.
- **One map, many people; no accounts yet** (Nov 2026, for the Startup
  Studio teams; this replaces "Single user for now"). Each team shares
  one site, and everyone on the team edits the same map: what a
  teammate adds shows up when you come back to the tab. Still not
  built: logins, several projects on one site, and any protection when
  two people save at once (the last save wins, and saving **Edit tour**
  replaces the whole stop list). Backups, Undo for deletes and an
  optional per-site passcode are the safety net for now.
- **Turso for cloud, SQLite locally** — Vercel deployment live; Turso provides persistent SQLite across deploys.
- **Layout adjustment, not auto-layout** (Nov 7): new waypoints get room 
  by pushing neighbours aside (`app/lib/make-room.ts`), never by 
  re-laying out the map, to preserve the user's mental map.
- **Tours will move to their own tab** — the main graph is a map for exploration; tours are guided paths. These are different purposes and warrant separate views. Dimming non-tour nodes on the main graph is no longer the desired approach. Tours tab should use Dagre auto-layout (left-to-right or top-to-bottom) rather than manual positioning. But - a counterpoint is that "preserving the users' mental map" is also key... so not working on this for now!
- **Waypoint content must be context-free.** A waypoint's description/notes should make sense regardless of which tour (or no tour) brought a reader to it. Tour-specific transition narrative ("now that you've seen X, let's look at Y") does not belong in waypoint notes — it contaminates the waypoint for every other entry point. For now, if a transition insight is worth keeping, prefer rephrasing it as a standalone true fact about the waypoint itself, or hold it in the tour's own description field as a stopgap. 
- **Tours as markdown.** Using live-render for a tour's markdown versus archived snapshot and the markodwn view is toggled from the tour bar.
-  **Markdown view is read-focused, no waypoint selection.** Unlike graph 
  view, clicking a stop in markdown view doesn't select the waypoint or 
  populate the right panel. Left as-is for now (July 6) — could be added 
  later if markdown view needs to support inspection/editing, not just 
  reading.
  - **Seed script and audit skill are kept separate, not merged.** The 
  seed-from-backup script (scripts/seed-from-backup.ts) is a destructive 
  write operation — it wipes and replaces dev.db from a production 
  backup. The audit-waypoints skill is strictly read-only by design (see 
  above). Merging them would mean one command sometimes writes and 
  sometimes only reads, which undermines the "always safe to run" trust 
  the audit skill was specifically redesigned to earn. (Since Oct 21 
  the audit skills read the live site's /api/data, not dev.db, so 
  they no longer depend on the seed script at all.)
  - **"Bridge" vs "Next" terminology still unresolved** (open since Session 
  11, resurfaced Session 14). Decide before touching more surfaces that 
  reference next-stop commentary.

---

## Constitution (8 principles — v1.3.0)

I. Simplicity Over Complexity — YAGNI enforced
II. Incremental Growth — one small verifiable step at a time
III. Intent Before Implementation — spec before code
IV. Clean Readable TypeScript — strict mode, no any
V. Minimal Clear UI — every element earns its place
VI. Waypoints and Tours are Universal — not just for code
VII. Flexible Navigation — code, intent, or both
VIII. Human and Agent Readable — every waypoint meaningful to humans AND agents

Full constitution: .specify/memory/constitution.md

---

## Research connections

- **Triple Debt paper** — cognitive debt + intent debt + technical debt
- **TagSEA** (2006) — predecessor, waypoints and routes in Eclipse: Storey, Cheng, Bull, Rigby, *Shared waypoints and social tagging to support collaboration in software development*, CSCW 2006, https://doi.org/10.1145/1180875.1180906
- **Tours Eclipse plugin** (2006) — direct ancestor of tour concept: Cheng, Desmond, Storey, *Presentations by programmers for programmers*, ICSE 2007, https://doi.org/10.1109/ICSE.2007.67 (`docs/papers/tours-2006.pdf`)
- **SHriMP views** (Storey, UVic) — nested graphs with fisheye zoom; the ancestor of this project's diagrams: see ADR 009
- **Habitat engineering** — Russ Miles, *The Sovereign Engineer*, and the AI Literacy Superpowers plugin: environments that make good AI output the default (related; intent for the agent)
- **Lattice** — Rahul Garg's open-source skills for AI coding assistants, from his martinfowler.com series on reducing friction in AI-assisted development (related; context for the agent)
- **SpecStory** — saves AI coding conversations as Markdown ("Intent is the new source code"); captures intent automatically, without curation
- **/grill-me** (Matt Pocock) — a Claude Code skill where the AI interviews you about a plan before writing code; questions first, like the suggest skills, but for the agent's benefit
- **DeepWiki, Google Code Wiki** — AI-generated repository wikis, the opposite approach (AI writes the understanding)
- **ICSE 2027 demo paper** — *Cognitive Tours: Making Understanding a Team Deliverable in AI-Assisted Development*, under review: `docs/papers/icse2027demo.pdf`; a longer version is on arXiv as *Cognitive Tours: Making Understanding a Deliverable in AI-Assisted Development*, https://arxiv.org/abs/2611.08456. Changes planned for the arXiv version: Worklist `reminder-arxiv-revision`
- **Missing Stop Sign blog post** (June 9, margaretstorey.com) — intent debt explained via the out-of-town-driver metaphor; first in a series
- **LACY - cognitive tours for onboarding**, to be presented at FSE 2026. Focused on code, semi-automated. See [here](https://arxiv.org/pdf/2603.25391)
- **Narrative driven development** https://specdriven.com/dialects/narrative-driven 
- **SDR** - social decision records from Team Topologies see [here](https://teamtopologies.com/news-blogs-newsletters/social-decision-records-and-team-apis-documenting-human-interactions-for-better-collaboration) 
- **CodeMap** presented at ICPC 2026, see [here](https://arxiv.org/html/2504.04553v3)
- See also [this] (scriptbyai.com/claude-code-resource-list/) 


---

  ## What to work on next (in priority order)

  - Architecture tour missing a stop for Tour Control Panel (Session 14) — 
  needs a stop covering it, likely inserted after CognitiveToursApp or 
  after TourBar, once audit-tours (or a manual pass) confirms full scope.

  - **`audit-tours` skill — v1 built (Oct 21)** at 
  `.claude/skills/audit-tours/SKILL.md`; run `/audit-tours since 
  YYYY-MM-DD`. Read-only; reads the site's /api/data (not dev.db). 
  Covers: which recently changed files have no waypoint or are in no 
  tour (Coverage), stale bridges, bridges that don't bridge or point 
  at the wrong next stop, redundant edges, and "consider" missing 
  stops. Drafts narratives only on request, after a nudge to try 
  first. Future improvements: the last scope bullet below (components 
  that grew a lot but are in no tour that should include them), and 
  tuning the heuristics once it's been used. Original scope, Session 
  14: `audit-waypoints` (per-node accuracy) had no counterpart for tour-level 
  coherence. When a component moves or is restructured (e.g. today's move 
  of docent's amber bar from TourBar into Tour Control Panel), tour 
  bridges and edges can go stale silently — nothing currently flags this, 
  a human has to happen to re-read the tour and notice. Concretely hit 
  tonight: a stale "implemented by" edge, a bridge still referencing a 
  component's old location, and a missing stop for a component that had 
  grown significantly (Tour Control Panel absent from the Architecture 
  tour despite being a first-class piece of CognitiveToursApp.tsx now). (Removed from this fork on Dec 11, `strip-plugin-skills`.)

  Scope for a first version, read-only like audit-waypoints, one finding 
  at a time:
    - Flag bridge text that references a specific UI location/component 
      by name, cross-check against where that thing's waypoint says it 
      currently lives.
    - Flag edges that create redundant paths to the same waypoint (e.g. 
      two different ancestors both leading to the same node via 
      "contains", when one is now transitive through the other).
    - Flag bridges that closely duplicate their own target waypoint's 
      description (a heuristic that the bridge isn't actually bridging).
    - Possibly: flag components with substantial recent changes (many 
      new sub-features, moved responsibilities) that don't yet appear as 
      a stop in any tour that should logically include them — likely the 
      hardest to automate well, may stay a manual check.

  Rewriting bridge prose and deciding a tour's shape stays a human task 
  either way — this tool would only be for surfacing drift, not fixing 
  it, consistent with audit-waypoints' philosophy of factual drift 
  reporting, not auto-correction.

  - Turso ADR tour ("Choosing a Database That Works in Production") has a 
  stale/incorrect bridge on the db.ts stop — was describing the old, 
  buggy TURSO_DATABASE_URL-presence check rather than the current 
  NODE_ENV check. Fixed Session 14. Stops 2-4 still have heavy 
  redundancy (description + aside + bridge repeating the same fact 
  3-4 times) — cosmetic, worth a cleanup pass, not urgent.
- Noticed several tours (Docent Mode, Turso ADR) with layered, repetitive 
  content in descriptions (multiple "Note:"/"History:"/"Update:" asides 
  saying the same thing) — unclear if from manual editing over multiple 
  sessions or something else. Worth keeping an eye on whether content 
  appears in waypoints without having been manually written — flagged 
  Session 14, unresolved.

  1. **Merge Waypoint panel + Tour Controls panel into one** — a ChatGPT 
    mockup (Session 14) showed a single consolidated right panel (tour 
    context, current stop, commentary, "what to notice" bullets, linked 
    artifacts as chips) rather than two side-by-side panels. Open 
    decision: merge now, or keep developing Tour Controls separately a 
    while longer first. If pursuing "what to notice" bullets, decide 
    whether this needs a new data model field on waypoints/tour stops, 
    or is just an authoring convention on existing fields.

3. **Compass icon** — small ring + needle SVG, add next to app title. 
   Markup ready (see session notes); needs Claude Code to place it and 
   decide favicon vs. header-only vs. both.

4. **Manual tour rewrite pass** — existing tours' narrative fields mostly 
   restate the waypoint's own description rather than bridging between 
   stops. Two tours ("Choosing a Database", "Building Docent Mode") 
   already do this well and can serve as the template. Rewriting the rest 
   is a manual, hands-on pass (not delegated) — intentional, to build the 
   habit. [not a code task but update to DB only]

5. **AI suggest feature** — "Suggest" button on waypoint description and 
   tour stop narrative fields. Deferred — may interfere with pedagogical 
   goals for Fall course; unresolved question of whether AI-generated 
   waypoints/narratives undermine the understanding-building the tool 
   exists to support. [use speckit]

6. ~~**Edge management panel**~~ — **done Dec 9** as About this link: 
   details in the right panel, label editable in place, Reverse, Delete 
   (with undo), end symbols, line style, and ends you can drag to other 
   attachment points. Double-click now opens the panel instead of 
   deleting. See "Links can be edited" in What is built.

7. **Tour and waypoint metadata** — add author (manual text field) and 
   updatedAt (auto-timestamp via Prisma @updatedAt) to both the Tour and 
   Waypoint models. Display tour metadata in markdown view and export 
   header; waypoint metadata in the detail panel. Coordinate with item 9: 
   spec 009's self-reported authorName (localStorage) should populate this 
   same author field rather than introducing a second one. 
   [probably don't need speckit]

8. **Tour entry UX — design direction (not yet built)** — [keep existing 
   text as-is] - but better home page needed and product page

9. **Multi-team support for Startup Studio (Fall 2026)** — see spec 009 
   draft. One link per team (no login), self-reported authorName via 
   localStorage, instructor overview page. Estimated 5-6 sessions, 
   targeted for August. Not urgent yet but has a real external deadline 
   (course starts September). [use speckit]

10. **Persistent tours-list panel** (Session 14, inspired by ChatGPT mockup) 
  — replace the tour-selector dropdown with a dedicated left-side panel 
  listing all tours (mirrors the mockup's TOURS list), with a separate 
  "Full Map" control rather than folding full map into the same dropdown. 
  Open questions: collapsible or always visible; does it coexist with the 
  dropdown during transition or replace it outright; layout impact of a 
  third panel (graph now flanked left and right).

11. **Tour-specific auto-layout** (Session 14) — tours currently reuse each 
  waypoint's manually-set full-map position, which can make a tour's path 
  visually incoherent since stops may be scattered wherever they landed 
  in the full map. Consider Dagre auto-layout (left-to-right or 
  top-to-bottom) applied only as a temporary view-time rearrangement when 
  viewing a tour, without overwriting the stored manual positions — 
  preserves the curated full-map mental map while giving tours a cleaner 
  path. Ties into the existing "Tours will move to their own tab" idea 
  already in Key Decisions.

12. **Waypoint and tour authoring skill, integrated with Bram** (idea, 
  Oct 20; later). A Claude Code skill that helps create waypoints and 
  tours while working in a repo through Bram. For example, after a 
  Worklist item lands, it could offer to draft a waypoint for what 
  changed, or a tour stop linking the change to its spec and ADR. The 
  human edits and saves it in the app. Open questions: the item 5 
  question, whether AI drafting undermines the understanding-building 
  (a possible answer: the skill asks questions and the human writes, 
  rather than the skill writing); whether it writes through the app's 
  API or produces a draft the human pastes in (the existing skills are 
  deliberately read-only); whether Bram's Worklist history (item drafts 
  and commits) is the right source for "what changed and why". Related: 
  item 5 (AI suggest), the `audit-tours` skill idea above, and 
  `docs/student-kit/` (once it exists). 
  **First version (Oct 21):** `/suggest-waypoint` and `/suggest-tour` 
  (`.claude/skills/`). Answers so far: they never write to the map 
  (the human enters everything in the app); they read the site's 
  /api/data; they use Bram's worklist history for the "why" when it's 
  there; they ask questions first and give fact fields (label, type, 
  path, edges, stop order) directly; descriptions and narratives are 
  drafted only on request, after a nudge to try first. Still open: 
  whether questions-first actually builds understanding (try it, and 
  with students), and adding them to the student kit. 
  **Second version (Nov 7, plugin 0.2.0):** after "mighty tedious" 
  (Nov 5), the suggest skills now write what the user approves: 
  suggest-waypoint creates waypoints and links in related batches of 
  2–5, placed beside the waypoints they link to (else in a row below 
  the map), with empty descriptions for the user to write in the app 
  (double-click); suggest-tour creates a tour or adds stops one tour 
  at a time, resending every existing narrative unchanged (a tour PUT 
  replaces the whole stop list) and checking afterwards, and points the 
  user to Edit tour for the description and narratives. "check" reads 
  them back; drafting still only on request, marked in Notes or the 
  tour description. They never delete, move existing waypoints, or 
  change the user's text without asking. 
  **Placement (Nov 7, plugin 0.2.3):** suggest-waypoint puts each new 
  waypoint at the average position of what it links to and makes room 
  the way the map does (a Python copy of `app/lib/make-room.ts` in the 
  skill, so it runs in any repo); the plan lists which existing 
  waypoints shift and how far, and offers the nearest empty spot 
  instead if more than ~8 would move or any by over 300 px. On Batch 
  A of the owner's map: 5 of 66 shifted, by 8–102 px. (Removed from this fork on Dec 11, `strip-plugin-skills`.)


---

## Open problems

- How to keep waypoints and tours in sync as the code evolves. Partly
  addressed by the audit and suggest skills and the backups; the fixes
  are still made by hand, on purpose.
- How the cognitive layer (this document and the app's waypoints)
  connects to the intent layer (Spec Kit) and the technical layer (code)
  in a sustainable way. Partly addressed, but it still takes a lot of
  manual work; the approach doesn't depend on Spec Kit or any one tool.
- See also the Open Question waypoints in the Cognitive Tours map.

---


## Stack reference

```
app/
  components/
    CognitiveToursApp.tsx — root state, all mutation handlers, Tour Controls panel
    WaypointGraph.tsx  — React Flow canvas (the map), with the breadcrumb/tour-title row above it and the bottom-left stack (New waypoint, the Diagrams menu, the Tours menu, React Flow's controls, Aa)
    WaypointDetail.tsx — About this waypoint: the body of the waypoint dialog (a right panel until Dec 10), with Also on, and Add to tour / Remove from tour, Show on another diagram, Edit and Delete (under More, or top-level on a minimal map)
    WaypointDialog.tsx — the dialog over the map that hosts WaypointDetail or LinkDetail, with Stop N of M / Prev / Next for a tour stop, and Open <diagram> for a door (Dec 10)
    TourBar.tsx        — tour selector, New Tour, Filter, Edit tour, markdown/graph toggle, Export, tour editor (top bar)
    TourMarkdownView.tsx — read-focused markdown rendering of a tour
    WaypointForm.tsx   — create/edit modal, with "Opens a diagram" (a door, or a new diagram named after the waypoint)
  lib/
    types.ts           — TypeScript interfaces (source of truth; Diagram, MAP_DIAGRAM_ID since Dec 10)
    project.ts         — per-site settings (NEXT_PUBLIC_*), the Start-here tour pick (per diagram), and the diagram URL (?d=) and breadcrumb-path helpers
    db.ts              — database client (Turso in production, local SQLite in dev)
    db-mappers.ts      — Prisma rows → AppState types
    mock-data.ts       — seed data (used only on first DB run)
  api/
    data/route.ts      — GET bulk load + seed
    waypoints/         — POST create, PUT/DELETE by id
    edges/             — POST create, DELETE by id
    tours/             — POST create, PUT/DELETE by id
    diagrams/          — POST create, PUT rename / DELETE by id (Dec 10; d-map can't be deleted)
    appearances/       — POST, PUT/DELETE by waypoint and diagram (Dec 11: a waypoint on another diagram)
prisma/
  schema.prisma        — DB schema (Diagram, Waypoint, Appearance, Edge, Tour, TourWaypoint)
  dev.db               — SQLite database (gitignored)
tests/                 — Playwright tests (isolated prisma/test.db)
scripts/
  seed-from-backup.ts  — refresh dev.db from a production /api/data backup
.specify/
  memory/constitution.md — 8 principles
specs/                 — Spec Kit feature specs
docs/adr/              — Architectural Decision Records 
```
<!-- COGNITIVE LAYER END -->

<!-- bram:start -->
@.claude/bram-conventions.md
<!-- bram:end -->
