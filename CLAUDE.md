@AGENTS.md
Last updated: December 11 2026

# CLAUDE.md — The Cognitive Bridge
> This file is the cognitive layer — the bridge between intent,
> understanding (waypoints and tours), and code.

<!-- COGNITIVE LAYER START -->

# Cognitive Tours — Project State for AI Agents

> Read this before touching any code or making any suggestions.

---

## What this project is

**A separate, parallel implementation** (Dec 11). This repo began as a fork
of Margaret-Anne Storey's Cognitive Tours (margaretstorey/cognitive-tours)
and is no longer one: Jon left GitHub's fork network and dropped the
`upstream` remote. It may never merge back. Its direction is git as the
shared store for maps, a static viewer on GitHub Pages, and the fewest
moving parts: issues #1 (umbrella), #2 (tree of diagrams, editing through
the Contents API) and #3 (the map as a file).

**Cognitive Tours** is a software comprehension tool where developers create
waypoints and guided tours to navigate intent, decisions, and code together.
The core thesis: understanding cannot be outsourced or automated. Tours you
create yourself repair your own cognitive debt. AI is a scaffold, not a substitute.

**GitHub:** judell/cognitive-tours (upstream, credited: margaretstorey/cognitive-tours)

---

## Must-knows

Each of these has cost a session before; the procedures are in `docs/agent/operations.md`. (Upstream's release rules, migrating every Turso database and `main`/`stable`, don't apply here: this repo deploys only to GitHub Pages.)

- **The map is the files in `maps/<name>/`; there is no database** (ADR 010). An edit in the app is a change in the working tree: commit `maps/<name>/` to share it, and don't hand-edit a file while the app may be writing it.
- **Run tests only in a scratch copy on their own port, never in the repo or on 3000:** `PORT=3021 npx playwright test`. The suite starts its own `next dev` (on a fresh copy of `tests/fixtures/map/`), which would collide with the dev server on 3000 and with the repo's `.next`.
- **Don't commit `.claude/settings.json`, `AGENTS.md`, `.claude/bram-reference/` or a leftover `dev.db`.** They are Bram's local setup and the pre-ADR-010 local database, not this project's work.
- **Rotate any credential that has been exposed** (chat, docs, a commit message, a commit): treat it as a real leak.
- **Everything in `maps/` except `local/` is public** once pushed: GitHub Pages serves the Declare viewer (`declare/`), which reads a map from its repo at view time (`?repo=<owner>/<name>&map=<folder>`; no `?repo=` reads this repo's `studio`), notes and file paths included. Review the `maps/` diff before committing. Pages rebuilds only when `declare/` changes; a map push needs no build.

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

**Note from tour review (June 16):** not every true relationship needs a graph edge. Some relationships are better expressed in a waypoint's own description than as a separate edge — especially when an edge would point backward through an otherwise linear tour sequence and create a confusing visual knot. Edges are for the map; not every map fact needs to become a tour beat.

**Note on dual-layer types (Session 13 July 7):** ADR and Test both legitimately 
belong to more than one Triple Debt layer (Intent and Technical). This 
isn't an inconsistency, it reflects that these two types sit at the seam 
between why something was built and how it was built. (Upstream's Layer
filter presets put them in both; the type filter went Dec 11, `minimal-only`.)

---

## Key decisions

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
- **Web app, not VS Code extension** — tool-agnostic, shareable URL.
- **Layout adjustment, not auto-layout** (Nov 7): new waypoints get room 
  by pushing neighbours aside (`app/lib/make-room.ts`), never by 
  re-laying out the map, to preserve the user's mental map.
  **The one sanctioned auto-arrangement** (Dec 11, `app/lib/arrange.ts`): boxes linked to a diagram's frame are laid out under it (inputs left, outputs below, runs on right), only on a just-made diagram or when asked (the diagram menu's Arrange around frame, undoable); never on load or any other edit.
- **Waypoint content must be context-free.** A waypoint's description should make sense regardless of which tour (or no tour) brought a reader to it. Tour-specific transition narrative ("now that you've seen X, let's look at Y") does not belong in a waypoint's description — it contaminates the waypoint for every other entry point. For now, if a transition insight is worth keeping, prefer rephrasing it as a standalone true fact about the waypoint itself, or hold it in the tour's own description field as a stopgap.
- **One mode: the minimal map is the app** (Dec 11, `minimal-only`; Jon:
  "Everything that can go should go. We can bring things back on demand").
  No tour bar, markdown view, exports, Intro, search, type filter, halos,
  file links, Notes, edit passcode, per-site settings or seeding; the app
  opens on the first tour of the diagram it lands on. A waypoint's `notes`
  and `filePath` stay in the map's JSON (a PUT leaves fields it isn't
  sent), unseen. Restore any of it from 1c3da9e.

---

## Open problems

- How to keep waypoints and tours in sync as the code evolves. The map is
  in git beside the code, so a diff shows both; the fixes are still made
  by hand, on purpose.
- How the cognitive layer (this document and the app's waypoints)
  connects to the intent layer and the technical layer (code) in a
  sustainable way.
- See also the Open Question waypoints in the Cognitive Tours map.

---

## Stack reference

```
app/
  layout.tsx, page.tsx, globals.css
  page.presentation.tsx, layout.presentation.tsx, [name]/page.presentation.tsx — the view-only Pages build's routes
  components/
    CognitiveToursApp.tsx — root state and every mutation handler; the title row, diagrams (?d=), tours, open on a tour, undo, batch actions, the tab-return refresh
    WaypointGraph.tsx  — React Flow canvas (the map), with the breadcrumb/tour-title row above it and the bottom-left stack (New waypoint, the Diagrams menu, the Tours menu, React Flow's controls)
    WaypointDialog.tsx — the card docked over the map's bottom-right that hosts WaypointDetail or LinkDetail, with Stop N of M / Prev / Next for a tour stop (Dec 10)
    WaypointDetail.tsx — About this waypoint, the editor: type, title, Markdown description, Opens, Also on, Add to / Remove from tour, Show on another diagram, Delete
    LinkDetail.tsx     — About this link: label, Reverse, Delete, end symbols, line style (Dec 9)
    WaypointForm.tsx   — the New waypoint form, with "Opens a diagram" (a door, or a new diagram named after the waypoint)
    Markdown.tsx       — a description rendered as Markdown
  lib/
    types.ts           — TypeScript interfaces (source of truth; waypoint types, Diagram, Appearance, MAP_DIAGRAM_ID)
    project.ts         — PRESENTATION, the opening tour pick, the diagram URL (?d=), breadcrumb path and diagram tree
    map-files.ts       — the map's file format: one JSON file per diagram, one record per line (ADR 010)
    map-store.ts       — the store: reads MAP_DIR on every request, queued writes of changed files
    db-mappers.ts      — the write routes' shared rules: link style and pin checks, where a link may go (linkAcrossDiagrams), positionOf
    waypoint-colors.ts, waypoint-icons.tsx — per-type colours and lucide icons
    make-room.ts       — layout adjustment around new waypoints
    arrange.ts         — Arrange around frame
  api/
    data/route.ts      — GET the whole map (an empty folder gets only d-map)
    waypoints/         — POST create, PUT/DELETE by id
    edges/             — POST create, PUT/DELETE by id
    tours/             — POST create, PUT/DELETE by id
    diagrams/          — POST create, PUT rename / DELETE by id (Dec 10; d-map can't be deleted)
    appearances/       — POST, PUT/DELETE by waypoint and diagram (Dec 11: a waypoint on another diagram)
tests/                 — Playwright tests against tests/fixtures/map/, copied fresh to tests/.map/ per run (snapshot-positions.ts and keep-positions.ts put pushed waypoints back; tours-menu.ts and zoom-to.ts are shared helpers)
scripts/
  map-dev.ts           — map:dev: next dev with MAP_DIR=maps/<name>
  import-map.ts        — map:import: an /api/data dump (URL or file) into maps/<name>/
  build-presentation-data.ts — presentation:data: every maps/<name>/ (not local/) into public/presentation/<name>/data.json for the Pages build (generated, gitignored)
maps/
  <name>/              — one subproject's map: <diagram id>.json per diagram, committed, read and written by the app (local/ is plain npm run dev's, gitignored)
docs/adr/              — Architectural Decision Records (001: React Flow; 009: nested diagrams; 010: the map is JSON files)
docs/agent/            — the reference files below
```

---

## Feature index (what is built and working)

One line per built feature, by area, in the order of its file; the entry itself, under this title, is in the file named. Undated lines are May–October.

### Map and card → `docs/agent/built-map-and-card.md`

- **Three-panel layout**
- **8 waypoint types with colour coding**
- **Create, edit, delete waypoints and tours**
- **Optional waypoint description**
- **Full map mode added**
- **Waypoint panel restructured**
- **Fixed a bug where the waypoint panel wrongly stayed hidden when**
- **Simplified empty-panel onboarding text**
- **New waypoint type: Deprecated**
- **Waypoint panel consistency pass** (Session 14)
- **Full map mode cleanup** (Session 14)
- **New waypoints appear where the cursor last was on the map** (Oct 27)
- **Double-click a waypoint on the graph to edit it** (Nov 4)
- **New waypoint, edge and tour ids get a random ending** (Nov 5)
- **An icon per waypoint type** (Nov 5)
- **The map makes room for new waypoints** (Nov 7)
- **Deletes can be undone** (Nov 10)
- **Select several waypoints and delete them as one** (Dec 9)
- **Two more waypoint types, Operation and Model** (Dec 9)
- **The panel floats over the map** (Dec 9)
- **The map refreshes when you come back to the tab** (Nov 11)
- **Edit a waypoint's words in place, in the panel** (Dec 7)
- **The card's buttons are top-level on a minimal map** (Dec 11)
- **On a minimal map the card is the editor** (Dec 11)
- **Descriptions and notes render as Markdown** (Dec 11)

### Tours → `docs/agent/built-tours.md`

- **Tours with Next/Prev navigation and tour focus mode**
- **Edge dimming fixed**
- **End-to-end docent feature tour**
- **Tour zoom/fit**
- **Tour stop focus** (Oct 20)
- **Tour title/description given their own non-overlapping row above the**
- **Tour Controls panel** (Session 14)
- **Tour Controls panel completed** (Session 14)
- **Tour suspend/resume** (Session 14)
- **Tour Controls text one more size larger** (Nov 3)
- **The whole tour stays in frame; emphasis moves** (Dec 9)
- **A tour is read by clicking; the map stays whole** (Dec 10)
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
- **Seed-from-backup script**
- **SETUP.md written**
- **No blank page on an unfamiliar repo** (Nov 5)
- **The skills are a Claude Code plugin** (Nov 5)
- **A "Claude Code skills" button on every site** (Nov 5)
- **A site can open on a tour** (Dec 10)
- **Stays light in dark-mode browsers** (Dec 1)
- **An audit for intent drift: `/audit-intent`** (Dec 3)
- **A minimal map: the first stop glows, and a setting strips the chrome** (Dec 10)
- **View-only presentations on GitHub Pages** (Dec 11)
- **A map in the repo, one folder per subproject** (Dec 11)
- **No database: the app reads and writes the map's JSON files** (Dec 11; ADR 010)
- **One mode: the minimal map is the app** (Dec 11, `minimal-only`)
- **Pages builds from maps/** (Dec 11): push `maps/<name>/` and the workflow generates the data; no snapshot step
- **Pages serves the Declare viewer, reading a map from its home repo** (Dec 12, `pages-from-home-repo`): `?repo=&map=&branch=` through raw.githubusercontent.com, no build; view-only wherever `server.mjs` doesn't answer `api/ping`

---

## Reference files

The detail lives in `docs/agent/`. Read the one that fits before you act:

- **Before changing a feature**, read its entry in `docs/agent/built-<area>.md` (find it from the Feature index above; search for the title). Entries record the user's words, testids, what each change reversed and which tests cover it.
  - `built-map-and-card.md`: the canvas, waypoint types, the card, in-place editing, make-room, undo, batch selection.
  - `built-tours.md`: reading and stepping a tour, the Tours menu, adding stops from the card.
  - `built-diagrams.md`: the diagram tree, doors, the frame box, appearances, the Diagrams menu, tours that cross diagrams.
  - `built-links.md`: the link panel, end symbols, reconnecting, label size.
  - `built-sites-and-chrome.md`: the stack, the header, the minimal map and opening on a tour, the Pages presentations, the map in the repo.
- **Before sharing a map, a change to a setting, or publishing a presentation**, read `docs/agent/operations.md`: local development, sharing a map through the repo, the settings that still apply, credential rotation, publishing to GitHub Pages. Upstream's backup, restore, Turso and `main`/`stable` procedures were removed from it on Dec 11.
- **When you add a feature**, put its entry at the end of the right `built-<area>.md` and one line for it in the Feature index here.

<!-- COGNITIVE LAYER END -->

<!-- bram:start -->
@.claude/bram-conventions.md
<!-- bram:end -->
