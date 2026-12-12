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

**A separate, parallel implementation** (Dec 11). This repo began as a fork
of Margaret-Anne Storey's Cognitive Tours (margaretstorey/cognitive-tours)
and is no longer one: Jon left GitHub's fork network and dropped the
`upstream` remote. It may never merge back. Its direction is git as the
shared store for maps, a static viewer on GitHub Pages, and the fewest
moving parts: issues #1 (umbrella), #2 (tree of diagrams, editing through
the Contents API) and #3 (the map as a file). Much below was written
upstream; where it describes upstream's deployment (Turso, Vercel, the
team sites), it is marked as inherited.

**Cognitive Tours** is a software comprehension tool where developers create
waypoints and guided tours to navigate intent, decisions, and code together.
The core thesis: understanding cannot be outsourced or automated. Tours you
create yourself repair your own cognitive debt. AI is a scaffold, not a substitute.

**Domains:** cognitive.tours | cognitivetours.dev
**GitHub:** judell/cognitive-tours (upstream, credited: margaretstorey/cognitive-tours)
**Research foundation:** Triple Debt Model paper, ACM Queue: https://queue.acm.org/doi/10.1145/3807966 (preprint arXiv:2603.22106)

---

## Must-knows

Each of these has cost a session before; the procedures are in `docs/agent/operations.md`. (Upstream's release rules, migrating every Turso database and `main`/`stable`, don't apply here: this repo deploys only to GitHub Pages.)

- **Never let `TURSO_DATABASE_URL` alone pick the database.** Any file choosing Turso or `DATABASE_URL` checks `NODE_ENV === 'production'` explicitly: the Turso variable is always in `.env`, and the June 30 bug sent dev and test writes to production.
- **Run tests only in a scratch copy on their own port (3001), never in the repo or on 3000.** The suite starts its own `next dev` on 3000 against test.db, which collides with the dev server already running there on dev.db and with the repo's `.next`.
- **Don't commit `.claude/settings.json`, `AGENTS.md`, `.claude/bram-reference/` or `dev.db`.** They are Bram's local setup and the local database, not this project's work.
- **Rotate any credential that has been exposed** (chat, docs, a commit message, a commit): treat it as a real leak.
- **`public/presentation/<name>/data.json` is published publicly** (GitHub Pages, on every push to `main` that changes it). Snapshot only what may be public, and review its diff before committing.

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
  by:** which Operations touch it. **Draw a pipeline as a flow** 
  (Dec 11): each state of the data is its own Data box, and the words 
  pass through the Operations, Data → Operation → Data, in plain solid 
  lines (the Transcription diagram: Heard → Timed → Paragraphed → 
  Attributed → Corrected → Edited words). A star, every Operation 
  writing one shared Data, was tried and dropped: Jon, "It wasn't 
  working, and we went to a more conventional flow"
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
- Operation → runs on → Model (socket at the model's end; Dec 11)
- X → does not depend on → Y (bar at the end not read)
- Data → Operation → Data (the flow; the input link unlabelled or 
  "you" when a person drives the step, the output "makes" or 
  "transforms")
- ADR → leads to → Operation or Model (the choice of an aligner or a 
  model is a decision)

**Suggested use of the link symbols** (Dec 9; chosen in the link panel; 
a convention, not enforced, and existing links have none):
- an **arrow at the *to* end** for the directed vocabulary above 
  (motivates, supported by, implemented by, leads to, validates, 
  threatens, performs, uses, feeds, makes, transforms);
- a **diamond at the whole's end** for *contains* and *decomposes into* 
  (the Feature or Code Component that holds the parts);
- **circles at both ends** for *alternative to* (neither end leads);
- a **socket at the model's or tool's end** for *runs on* (replaces 
  borrowing the circle for Operation → uses → Model; Dec 11);
- a **bar at the end not read** for *does not depend on*;
- a **dotted line plus a label** for *only when…* (the condition), e.g. 
  "runs on, when on macOS 26" with a socket;
- **no double line for the spine** (Dec 11): drawn double on the 
  Transcription flow and reverted, Jon: "just clutter really". The 
  style stays available in the link panel;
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
- **One map, many people; no accounts yet** (*inherited from upstream*; here the direction is git as the shared store, issue #3) (Nov 2026, for the Startup
  Studio teams; this replaces "Single user for now"). Each team shares
  one site, and everyone on the team edits the same map: what a
  teammate adds shows up when you come back to the tab. Still not
  built: logins, several projects on one site, and any protection when
  two people save at once (the last save wins, and saving **Edit tour**
  replaces the whole stop list). Backups, Undo for deletes and an
  optional per-site passcode are the safety net for now.
- **Turso for cloud, SQLite locally** — *inherited from upstream*: Vercel and Turso were upstream's deployment. This repo runs SQLite locally and publishes only to GitHub Pages; the Turso code stays until issue #1 removes it.
- **Layout adjustment, not auto-layout** (Nov 7): new waypoints get room 
  by pushing neighbours aside (`app/lib/make-room.ts`), never by 
  re-laying out the map, to preserve the user's mental map.
  **The one sanctioned auto-arrangement** (Dec 11, `app/lib/arrange.ts`): boxes linked to a diagram's frame are laid out under it (inputs left, outputs below, runs on right), only on a just-made diagram or when asked (the diagram menu's Arrange around frame, undoable); never on load or any other edit.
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


## Current technical state

### What is NOT yet built
- File content preview in detail panel
- AI-guided waypoint creation
- Export to JSON (a tour/map export format; `/api/data` is only a raw backup)
- ~~Edge deletion via UI~~ — done Dec 9: Delete in the link panel (keyboard delete still unreliable on Mac)
- ~~Edge detail/edit panel~~ — done Dec 9: About this link (see "Links can be edited" above)
- Separate Tours tab with independent layout
- Suggest mode for waypoints, waypoint description, tours, tour description and tour stop narration

### Known issues
- Edge deletion via keyboard doesn't work reliably on Mac
- **Double-click means edit on a node but delete on an edge** (Nov 4) — 
  **retired Dec 9.** Double-clicking an edge used to delete it at once, 
  with no confirmation, so a double-click that missed a node by a few 
  pixels could delete an edge (undoable since Nov 10). Now a click or 
  double-click on a link opens **About this link** in the panel, and 
  Delete lives there (see "Links can be edited" in What is built).
- Some tour connections point at wrong nodes (e.g. FileType → CognitiveTourApp should point to the Waypoints feature node instead) — needs a pass to verify across all tours
- **Vercel Git connection can silently disconnect** (*inherited from upstream; this repo doesn't deploy to Vercel*). If pushes stop triggering deploys (commits show on `origin/main` via `git log`, but nothing new appears in Vercel's Deployments tab), check Project Settings → Git in Vercel. It may show "Connect Git" instead of a connected repo. Fix: reconnect via "Adjust GitHub App Permissions" if the repo isn't listed, then "Connect."
- **Undo for deletes only, and no multi-user conflict protection** — 
  since Nov 10, deleting a waypoint or a link can be undone (Undo toast 
  or Ctrl/⌘-Z, this page view only; since Dec 9 a batch delete from the 
  selection bar too, as one entry), but edits, moves and tour deletes 
  can't, nor (Dec 9) a link's reconnect, restyle, rename or Reverse 
  (drag or click it back), and there is no locking. With multiple users, concurrent edits 
  can overwrite each other silently. Back up /api/data before 
  collaborative sessions.
  - **Redeploy button doesn't always trigger a build** (*inherited from upstream, Vercel*). Manually clicking "Redeploy" from the Deployments list may not produce a new deployment. Try Redeploy from inside a specific deployment's detail page instead; if that also fails, a trivial no-op commit (even via GitHub's web editor) reliably forces a fresh build.

### Small improvements (quality of life)

- Docent narrative bar hard to see in graph view — contrast/visibility 
  issue noted Session 13, needs investigation (color? size? overlap with 
  graph elements?). Need to play around with this.
  - Rename "Next" button to "Continue tour" in the Tour Controls panel 
  (Session 14, drafted from ChatGPT mockup inspiration, not yet done).


---

## Stack reference

```
app/
  layout.tsx, page.tsx, globals.css
  components/
    CognitiveToursApp.tsx — root state and every mutation handler; the header row, diagrams (?d=), tours, undo, batch actions
    WaypointGraph.tsx  — React Flow canvas (the map), with the breadcrumb/tour-title row above it and the bottom-left stack (New waypoint, the Diagrams menu, the Tours menu, React Flow's controls)
    WaypointDialog.tsx — the card docked over the map's bottom-right that hosts WaypointDetail or LinkDetail, with Stop N of M / Prev / Next for a tour stop (Dec 10)
    WaypointDetail.tsx — About this waypoint: the card's body, with Also on, and Add to tour / Remove from tour, Show on another diagram, Edit and Delete (under More, or top-level on a minimal map)
    LinkDetail.tsx     — About this link: label, Reverse, Delete, end symbols, line style (Dec 9)
    TourBar.tsx        — tour selector, New Tour, Filter, Edit tour, markdown/graph toggle, Export, tour editor (pills in the header row; not rendered on a minimal map)
    TourMarkdownView.tsx — read-focused markdown rendering of a tour
    WaypointForm.tsx   — create/edit modal, with "Opens a diagram" (a door, or a new diagram named after the waypoint)
    StartHere.tsx      — the Intro walkthrough
  lib/
    types.ts           — TypeScript interfaces (source of truth; waypoint types, Diagram, Appearance, MAP_DIAGRAM_ID)
    project.ts         — per-site settings (NEXT_PUBLIC_*), the Start-here tour pick, the diagram URL (?d=), breadcrumb path and diagram tree
    map-files.ts       — the map's file format: one JSON file per diagram, one record per line (ADR 010)
    map-store.ts       — the store: reads MAP_DIR on every request, queued writes of changed files
    db-mappers.ts      — link and position validation (edgeStyleData, linkAcrossDiagrams, endsOf, positionOf); its Prisma row mappers are unused
    db.ts              — unused since json-store (ADR 010); remove-prisma deletes it
    waypoint-colors.ts, waypoint-icons.tsx — per-type colours and lucide icons
    make-room.ts       — layout adjustment around new waypoints
    seen.ts            — the red "new to you" halo and the tab-return refresh
    tour-markdown.ts   — markdown view/export text
    edit-passcode.ts   — the optional per-site edit passcode
    sites.ts           — every site, from MY_SITE_URL and SITE_NAMES
    repo.ts, code-folder.ts — per-browser repo URL and local folder for file links
    mock-data.ts       — seed data (written into an empty map folder unless SEED_ON_EMPTY=false)
  api/
    data/route.ts      — GET bulk load + seed
    waypoints/         — POST create, PUT/DELETE by id
    edges/             — POST create, PUT/DELETE by id
    tours/             — POST create, PUT/DELETE by id
    diagrams/          — POST create, PUT rename / DELETE by id (Dec 10; d-map can't be deleted)
    appearances/       — POST, PUT/DELETE by waypoint and diagram (Dec 11: a waypoint on another diagram)
    backup-nightly/, reset-nightly/ — the Vercel crons (nightly backups; the demo's hourly reset)
prisma/                — unused since json-store (ADR 010); remove-prisma deletes it
tests/                 — Playwright tests against tests/fixtures/map/, copied fresh to tests/.map/ per run (snapshot-positions.ts and keep-positions.ts put pushed waypoints back)
scripts/
  map-dev.ts           — map:dev: next dev with MAP_DIR=maps/<name>
  import-map.ts        — map:import: an /api/data dump (URL or file) into maps/<name>/
  seed-from-backup.ts  — unused since json-store; remove-prisma deletes it
  snapshot-presentation.ts — the view-only Pages snapshot (notes and paths stripped)
  backup-all-sites.ts, restore-production-from-backup.ts — inherited from upstream, unused here
maps/
  <name>/              — one subproject's map: <diagram id>.json per diagram, committed, read and written by the app (local/ is plain npm run dev's, gitignored)
.specify/
  memory/constitution.md — 8 principles
specs/                 — Spec Kit feature specs
docs/adr/              — Architectural Decision Records (009: nested diagrams; 010: the map is JSON files)
docs/agent/            — the reference files below
```

---

## Feature index (what is built and working)

One line per built feature, by area, in the order of its file; the entry itself, under this title, is in the file named. Undated lines are May–October.

### Map and card → `docs/agent/built-map-and-card.md`

- **Three-panel layout**
- **8 waypoint types with colour coding**
- **filePath field on waypoints with clipboard copy and VS Code link**
- **Create, edit, delete waypoints and tours**
- **Filter/hide waypoints by type - toggle panel with active badge**
- **Optional waypoint description**
- **Search/filter bar on graph**
- **Full map mode added**
- **Waypoint panel restructured**
- **Fixed a bug where the waypoint panel wrongly stayed hidden when**
- **Search box moved to a compact top-right overlay on the canvas**
- **Simplified empty-panel onboarding text**
- **New waypoint type: Deprecated**
- **Select all / Select none buttons added to the waypoint type filter**
- **Filter panel closes on click-away** (Oct 20)
- **Layer filter presets**
- **Filter panel resets on tour load**
- **Waypoint panel consistency pass** (Session 14)
- **Full map mode cleanup** (Session 14)
- **New waypoints appear where the cursor last was on the map** (Oct 27)
- **Double-click a waypoint on the graph to edit it** (Nov 4)
- **New waypoint, edge and tour ids get a random ending** (Nov 5)
- **An icon per waypoint type** (Nov 5)
- **A red halo on what's new to you** (Nov 7)
- **The map makes room for new waypoints** (Nov 7)
- **Deletes can be undone** (Nov 10)
- **Select several waypoints and delete them as one** (Dec 9)
- **Two more waypoint types, Operation and Model** (Dec 9)
- **The panel floats over the map** (Dec 9)
- **"New to you only" in the filter panel** (Nov 10)
- **The map refreshes when you come back to the tab** (Nov 11)
- **Edit a waypoint's words in place, in the panel** (Dec 7)
- **The card's buttons are top-level on a minimal map** (Dec 11)
- **On a minimal map the card is the editor** (Dec 11)
- **Descriptions and notes render as Markdown** (Dec 11)

### Tours → `docs/agent/built-tours.md`

- **Tours with Next/Prev navigation and tour focus mode**
- **Edge dimming fixed**
- **tours/ folder established for markdown tour exports**
- **Docent mode**
- **Markdown view for tours**
- **VS Code links in markdown view**
- **Alphabetical ordering in tour waypoint picker**
- **Playwright test for docent mode amber bar**
- **End-to-end docent feature tour**
- **Graph view is now the default**
- **Tour zoom/fit**
- **Tour stop focus** (Oct 20)
- **Tour title/description given their own non-overlapping row above the**
- **"Next up" narrative**
- **Markdown view field labels added**
- **Stop numbers and waypoint type badges added to markdown view/export**
- **Export full map**
- **Tour Controls panel** (Session 14)
- **Tour Controls panel completed** (Session 14)
- **Tour suspend/resume** (Session 14)
- **Markdown view next-stop commentary recolored red → amber, matching**
- **Tour Controls text one more size larger** (Nov 3)
- **Tour editor shows where each bridge leads** (Nov 5)
- **The whole tour stays in frame; emphasis moves** (Dec 9)
- **A tour is read by clicking; the map stays whole** (Dec 10)
- **Edit tour asks before losing work** (Dec 7)
- **The current stop speaks in a speech bubble on the map, and one panel says what it is** (Dec 7)
- **A Tours menu on the map, and a tour's stops defined from the card** (Dec 10)
- **Closing the card refits the diagram on a minimal map; no phantom selection bar** (Dec 11)
- **The Tours menu and the Tour: selector list every tour on the site** (Dec 11)
- **A tour's name is editable in place on the map** (Dec 11)
- **Dimmed links keep faded labels; links between tour stops show at 60 %** (Dec 11)

### Diagrams → `docs/agent/built-diagrams.md`

- **Diagrams: the data and API** (Dec 10)
- **Diagram navigation: one diagram at a time, doors, breadcrumb and the URL** (Dec 10)
- **Doors and tours from the app: a door from the waypoint form, rename and delete a diagram from the breadcrumb, and a tour belongs to its diagram** (Dec 10)
- **Double-click descends; a plain breadcrumb trail** (Dec 10)
- **The child is the parent box opened; links that leave a diagram are stubs; a Product type** (Dec 10)
- **A New diagram icon in the stack** (Dec 11)
- **The door is a member of its diagram: a tour may open with it, links may join it; no guide lines** (Dec 11)
- **A Diagrams menu in the stack** (Dec 11)
- **A Group type, and "Door type"** (Dec 11)
- **Make a diagram from a selection** (Dec 11)
- **Links that leave a diagram are chips, not stubs** (Dec 11)
- **A waypoint can appear on several diagrams** (Dec 11)
- **No chips: a link is drawn where both its ends are** (Dec 11)
- **The frame box takes links like any waypoint** (Dec 11)
- **A tour can cross diagrams** (Dec 11)
- **Soft door arrows** (Dec 11)
- **Arrange around frame** (Dec 11)

### Links → `docs/agent/built-links.md`

- **Edge labels showing relationships between waypoints**
- **Drag to connect waypoints with optional edge label prompt**
- **Links can be edited: a panel, end symbols, and reattachable ends** (Dec 9)
- **Link size follows the zoom; the Aa button is gone** (Dec 11)
- **Link vocabulary: socket and bar symbols, dotted and double lines** (Dec 11)
- **Links attach at facing sides on each diagram unless pinned there by hand; Unpin** (Dec 11; migration `20261211180000_add_edge_handles_diagram`)

### Sites and chrome → `docs/agent/built-sites-and-chrome.md`

- **Next.js 16 + TypeScript + Tailwind + React Flow**
- **SQLite + Prisma persistence**
- **30+ seeded waypoints and 4 tours**
- **Spec Kit installed with constitution at**
- **Deployed to Vercel with Turso persistent SQLite**
- **Root component renamed CognitiveToursApp, repo renamed to**
- **Page title fixed**
- **Git repository reconnected in Vercel project settings**
- **README written and reflects current project state**
- **Constitution updated to Cognitive Tours**
- **ADR 003**
- **Playwright test isolation fixed** (June 30)
- **UI polish pass** (Sessions 11-12)
- **"+ New Tour" ungrouped from the tour dropdown; toolbar button order**
- **Bigger/bolder app title and tagline on black header**
- **Seed-from-backup script**
- **SETUP.md written**
- **TourBar scope reduced** (Session 14)
- **No blank page on an unfamiliar repo** (Nov 5)
- **The skills are a Claude Code plugin** (Nov 5)
- **A "Claude Code skills" button on every site** (Nov 5)
- **Visitor counts on every site** (Nov 7)
- **A "Start here" walkthrough on every site** (Nov 7)
- **One row above the map** (Dec 9)
- **A site can open on a tour** (Dec 10)
- **Stays light in dark-mode browsers** (Dec 1)
- **An audit for intent drift: `/audit-intent`** (Dec 3)
- **"Start here" is now "Intro"** (Dec 7)
- **A minimal map: the first stop glows, and a setting strips the chrome** (Dec 10)
- **View-only presentations on GitHub Pages** (Dec 11)
- **A map in the repo, one folder per subproject** (Dec 11)
- **No database: the app reads and writes the map's JSON files** (Dec 11; ADR 010)

---

## Reference files

The detail this file used to carry lives in `docs/agent/`, moved there unchanged. Read the one that fits before you act:

- **Before changing a feature**, read its entry in `docs/agent/built-<area>.md` (find it from the Feature index above; search for the title). Entries record the user's words, testids, what each change reversed and which tests cover it.
  - `built-map-and-card.md`: the canvas, waypoint types, the card, in-place editing, halos, make-room, undo, batch selection.
  - `built-tours.md`: reading and stepping a tour, docent narratives, the markdown view and exports, the tour editor, the Tours menu.
  - `built-diagrams.md`: the diagram tree, doors, the frame box, appearances, the Diagrams menu, tours that cross diagrams.
  - `built-links.md`: the link panel, end symbols, reconnecting, label size.
  - `built-sites-and-chrome.md`: the stack and deployment, the header, per-site settings, minimal map, open on tour, the Intro, the plugin history.
- **Before a schema change, a change to a setting, or publishing a presentation**, read `docs/agent/operations.md`: local development and migrations, the `NEXT_PUBLIC_*` settings that still apply, credential rotation, publishing to GitHub Pages. Upstream's backup, restore, Turso and `main`/`stable` procedures were removed from it on Dec 11.
- **For background or the old backlog**, read `docs/agent/research.md`: related work and papers, and the "What to work on next" list.
- **When you add a feature**, put its entry at the end of the right `built-<area>.md` and one line for it in the Feature index here.

<!-- COGNITIVE LAYER END -->

<!-- bram:start -->
@.claude/bram-conventions.md
<!-- bram:end -->
