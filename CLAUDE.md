@AGENTS.md
Last updated: December 13 2026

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

- **The map is the files in `maps/<name>/`; there is no database** (ADR 010). An edit in the viewer is a change in the working tree: commit `maps/<name>/` to share it, and don't hand-edit a file while `server.mjs` may be writing it.
- **A map lives in the repo it maps** (ADR 011). This repo's own map is `maps/architecture/` (the default). Bram Studio's is in `judell/bram-studio`: edit it from here with `node server.mjs --map ../bram-studio/maps/studio`, and commit it with the toolbar's **Commit** (Dec 18): whoever edits a map commits it, in its home repo, on the branch checked out there, with no Worklist item. Don't commit a map Jon is editing; that click is theirs. Its Bram can stay minimized: read its history through its `/__search`. `maps/fixture/` is frozen test data, not a map to edit.
- **The React app is gone** (Dec 13, issue #4). The app is the Declare viewer (`declare/`) and `server.mjs`; there is no `npm install`. The React code, its Playwright tests and their history are at 0ec24b6; `docs/agent/history/` keeps the feature record.
- **The engine is our fork's, `~/declarelang`** (Dec 18). `server.mjs` runs the viewer on that checkout's built bundles (`npm run build` there, then reload; the server's start line says which engine and when it was built), and Pages builds with `judell/declarelang` at the commit pinned in `.github/workflows/pages.yml`. Run the viewer checks on a commit before pinning it.
- **Tests are two kinds, neither touches the real map:** the viewer's, run with the Declare checkout's `verify` (`~/declarelang`; the commands are in `declare/README.md`), and `node declare/tests/routes.mjs`, which runs `server.mjs` against a scratch copy of `maps/fixture/`. Both read `maps/fixture/`, a frozen copy of the Studio map.
- **The full checks wait for the commit** (Dec 24; Jon: "we need to defer the slow checks to the commit phase, it is way too slow for experimental development"). While a change is being tried out, and for each round of feedback, run only the one or two viewer scripts for what changed (`declare/tests/run-verify.sh <name>`), and `routes.mjs` if `server.mjs` changed; then hand it over, saying what was run and what wasn't. At **Commit**, or **Start & commit**, run them all once, first (`run-verify.sh` with no names, and `routes.mjs`); if one fails, nothing is committed until it is fixed.
- **Don't commit `.claude/settings.json`, `AGENTS.md` or `.claude/bram-reference/`.** They are Bram's local setup, not this project's work.
- **Rotate any credential that has been exposed** (chat, docs, a commit message, a commit): treat it as a real leak.
- **Everything in `maps/` except `local/` is public** once pushed: GitHub Pages serves the Declare viewer (`declare/`), which reads a map from its repo at view time (`?repo=<owner>/<name>&map=<folder>`; no `?repo=` reads this repo's `architecture`), notes and file paths included. Review the `maps/` diff before committing. Pages rebuilds only when `declare/` changes; a map push needs no build.

---

## The ontology (waypoint types and their meaning) - note not evaluated

Margaret-Anne's intended ontology — not fully implemented yet:

**Strategic level:**
- **Persona** (Dec 17) — someone who arrives with something in hand and 
  something they want to do, in their own voice ("I have a screen 
  recording and I want to edit and annotate it"). Where a map for readers 
  starts. Tan, lucide `User`
- **Goal** — the highest level "why" (e.g. "Mitigate and repair cognitive debt") — now implemented as a type ✅
- **Product** (Dec 10) — the thing being made, the root of a map; its 
  Features sit beside it on the root diagram and each opens the diagram 
  below (see ADR 009)
- **User Need** — specific needs that support goals

**Tactical level:**
- **Feature** — capabilities of the tool, can decompose into sub-features
- **Code Component** — implementation artifacts, intended to be hierarchical (high → low level) but currently flat
- **Decision** (called ADR until Dec 17; the viewer reads an old map's
  `ADR` as Decision) — a choice made and why, linked to what it led to
- **Test** — linked to features they validate
- **Repo** (Dec 18) — a git repository: where code, branches and a map live
- **Issue** (Dec 18) — a reported problem or request, on the forge
- **Branch** (Dec 18) — a line of commits, apart from main
- **Worktree** (Dec 18) — a second working folder of one repo, with a 
  branch checked out
- **Pull Request** (Dec 18) — a branch offered for review and merging
- **Risk** — linked to features or Decisions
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
- **Tour** (Dec 18) — a way into a tour: a box that opens a diagram, and
  whose arrow starts that diagram's first tour at stop 1. Cyan, lucide
  `Route`. It took the place of **Group** (Dec 11), a door that said only
  that it was one; Jon: "group is a bad type right now, means nothing". An
  old map's Group keeps its word, in slate
- **Todo** — work to be done (not yet implemented as a type)

**Intended edge semantics but not enforced:**
- Persona → has → User Need
- Persona → starts with → Feature
- Goal → motivates → User Need
- Product → offers → Feature
- User Need → supported by → Feature
- Feature → contains → Feature
- Feature → implemented by → Code Component
- Code Component → decomposes into → Code Component
- Decision → leads to → Code Component
- Decision → leads to → Feature (in addition to Code Component, when its 
  primary motivation is a user-facing capability rather than an 
  implementation detail)
- Test → validates → Feature
- Repo → contains → Code Component, Branch
- Issue → worked on in → Branch
- Branch → checked out in → Worktree
- Branch → proposed by → Pull Request
- Pull Request → resolves → Issue
- Pull Request → changes → Code Component
- Risk → threatens → Feature or Decision
- Operation → feeds → Operation (one's output is the next's input)
- Operation → alternative to → Operation (two ways to do the same work)
- Code Component → performs → Operation
- Operation → uses → Model
- Operation → runs on → Model (socket at the model's end; Dec 11)
- X → does not depend on → Y (bar at the end not read)
- Data → Operation → Data (the flow; the input link unlabelled or 
  "you" when a person drives the step, the output "makes" or 
  "transforms")
- Decision → leads to → Operation or Model (the choice of an aligner or a 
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

**Note on dual-layer types (Session 13 July 7):** Decision (then ADR) and Test both legitimately 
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
- **Layout adjustment, not auto-layout** (Nov 7): never re-lay out the map, to preserve the user's mental map. The React app pushed neighbours aside for a new waypoint (make-room) and had one sanctioned auto-arrangement (Arrange around frame, Dec 11). **Both were dropped with the viewer** (Dec 12): a new waypoint appears where asked and nothing is pushed aside. Bring them back on demand. **The arrangement is view-time only** (Dec 14, `tour-layout-at-any-width`): the viewer derives, from the stored positions, a layout for the window it is shown in (reshaped to the window's proportions, boxes pushed apart, link ends re-attached); the files never change for a resize, and a drag or a double-click is mapped back to the stored layout.
- **Waypoint content must be context-free.** A waypoint's description should make sense regardless of which tour (or no tour) brought a reader to it. Tour-specific transition narrative ("now that you've seen X, let's look at Y") does not belong in a waypoint's description — it contaminates the waypoint for every other entry point. For now, if a transition insight is worth keeping, prefer rephrasing it as a standalone true fact about the waypoint itself, or hold it in the tour's own description field as a stopgap.
- **One mode: the minimal map is the app** (Dec 11, `minimal-only`; Jon:
  "Everything that can go should go. We can bring things back on demand").
  No tour bar, markdown view, exports, Intro, search, type filter, halos,
  file links, Notes, edit passcode, per-site settings or seeding. A waypoint's
  `notes` and `filePath` stay in the map's JSON (the server leaves fields it
  isn't sent), unseen. Restore any of it from 1c3da9e (React). The viewer
  keeps this one mode.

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
declare/
  index.html           — the page: imports the Declare engine from a URL and boots app.declare
  toolkit/             — Declare's flow and steps toolkit, unedited copies included by app.declare (commit named in declare/README.md)
  app.declare          — the viewer and editor: diagrams, doors, tours, cards, links, undo, the toolbar (Diagrams, Tours, zoom, Fit, Commit)
  README.md            — what the viewer does, how to run it, its tests and the log vocabulary
  tests/               — viewer checks (verify scripts, stubs in tests/stub/) and routes.mjs (the server, no browser)
server.mjs             — dependency-free Node: serves the repo, takes the viewer's writes (one route per edit), keeps the file format byte for byte, journals every edit; its header lists the routes and the records
maps/
  architecture/        — this repo's own map, the default: <diagram id>.json per diagram, committed
  fixture/             — frozen copy of Bram Studio's map, test data only (its home is judell/bram-studio)
  local/               — scratch, gitignored
skills/commit-map/     — splits a map's uncommitted edits into several commits, when one isn't enough
.github/workflows/pages.yml — uploads declare/ to GitHub Pages; runs only when declare/ changes
docs/adr/              — ADRs (001: React Flow, superseded; 009: nested diagrams; 010: the map is JSON files; 011: a map lives in the repo it maps)
docs/agent/            — operations.md, built-declare.md; history/ is the React app's feature record
docs/patterns/         — Story Shapes: pattern library for spatial storytelling in Cognitive Tours (issue #6)
```

Run it: `node server.mjs` (this repo's map; `--map <folder>` for another, port 8300), then open the URL it prints. Pages and any plain file server show the map view-only.

---

## Feature index (what is built and working)

The viewer's features, one line each. The detail is in `declare/README.md` (what each does) and `docs/agent/built-declare.md` (how it came about). The React app's index, with the user's words, is in `docs/agent/history/`.

- **Declare viewer, a small write server and the commit-map skill** (Dec 12)
- **Edits: words, waypoints, links, undo** (Dec 12): title and description in place, double-click to add a waypoint, drag a grip to link, Delete, Undo for deletes
- **Pages serves the viewer, reading a map from its home repo** (Dec 12, `pages-from-home-repo`): `?repo=&map=&branch=` through raw.githubusercontent.com, no build
- **A toolbar: Diagrams, Tours, zoom and Fit** (Dec 12, `stack-menus`)
- **Set a waypoint's type, every type has a colour** (Dec 12, `waypoint-type`)
- **Viewer parity** (Dec 13, `viewer-parity`): doors and Opens, appearances (Show on, Remove from), New diagram, rename, New tour, tour stops from the card, link end symbols and line styles, the log, the Commit review and handoff to Bram
- **A waypoint's card sits beside it; tour Prev and Next are in the toolbar** (Dec 13)
- **A tour stop has its own URL** (Dec 13, `tour-stop-in-url`): `#<diagram>/<tour>/<stop>`; a reload or a shared link opens the tour there, and Back and Forward step through it
- **A map lives in its home repo; two Bram windows build it** (Dec 13, ADR 011, `studio-map-to-home`): Bram Studio's map moved to `judell/bram-studio`; `maps/fixture/` keeps a frozen copy for the tests
- **Boxes sized to their titles; links selectable along the curve; empty labels hidden** (Dec 13)
- **A tour at any width; the diagram adapts to the window** (Dec 14, `tour-layout-at-any-width`): under 720 px the card docks under the map; a tour fits between 0.75 and full size and brings each stop into view as it comes; the drawn layout is derived from the stored one for the window (reshaped, pushed apart, link ends re-attached), never written; `tests/tour-width.mjs`
- **Cards: quieter, smaller, with a − / + for the text** (Dec 14, `card-typography-and-text-size`): title 16, description 14, muted lines 12; five sizes stepped from the card's header, kept in local storage for every card
- **Persona, and a lucide icon for every type** (Dec 17, `persona-type-and-icons`): before the type's name on boxes and cards; the path data is in the `kinds` dataset in `app.declare`
- **Delete diagram** (Dec 17, `delete-diagram`): **Diagrams → Delete diagram** (and Text view), deleting non-empty non-Overview diagrams with full **Undo** (`delete-diagram` in `server.mjs`)
- **Open the map here** (Dec 18, `opening-diagram`): **Diagrams → Open the map here** (and Text view) makes the diagram shown the one the map opens on, the root of the tree and trail; marked `"opensMap":true` on its record (`set-opening` in `server.mjs`), `d-map` when nothing is marked; the old overview becomes deletable
- **Undo is a toolbar icon that opens the stack; no Saved notice** (Dec 18, `undo-stack-menu`): the top bar says only “Not saved: <why>”
- **Undo and redo every edit** (Dec 18, `full-undo`): ⌘Z, ⇧⌘Z, or a pick in the list, back or forward; changes of selection too, kept by the tab; the last 500 edits, kept by `server.mjs` in `<map folder>/.history.db` (git-ignored; the map is still its JSON files), the same in every tab, through restarts and commits; refused where a record has changed since; `tests/undo.mjs`
- **The engine is our fork's, for editing and viewing** (Dec 18, `engine-from-local-checkout`, `pages-engine-from-fork`): `server.mjs` serves the local Declare checkout under `/declare-engine/` and points the page at it; Pages builds with `judell/declarelang` at a pinned commit
- **Repo, Issue, Branch, Worktree and Pull Request types** (Dec 18, `git-work-types`): each with a colour and a lucide icon, after Test in the type menus
- **A link's curve fits the room between its boxes** (Dec 18, `link-curves-fit-the-gap`): at most half the gap ahead, so a curve doesn't swing across its neighbours; `tests/link-curves.mjs`
- **The toolkit is included, not pasted** (Dec 18, `include-the-toolkit`): `declare/toolkit/` holds unedited copies of Declare's two files; the local build's stale check covers every file of ours it read
- **A reattached link stays put** (Dec 18, `link-reattach-saves`): an end dragged to another point of its box is saved, and kept on that diagram (`handlesDiagramId`), until a drop of one of its boxes turns it away; other links still choose sides that face
- **Commit commits** (Dec 18, `commit-map-directly`): the review's **Commit** makes one git commit of the map (`POST api/commit`), exactly as listed, with a message made from the list; no agent, no Worklist, no push
- **Links turn when a box is dropped; an end can be dragged to another box** (Dec 18, `editing-batch`): `faceLinks()` at the drop; `set-link` takes `source` and `target`, keeping label, symbols and line
- **Cross out and Replace** (Dec 18, `cross-out-and-replace`): a red X on a waypoint that was true and has changed (`crossedOut`), and a new box beside it linked "replaced by"; for mistakes, Delete
- **"Try it:" paragraphs show only where the map can be edited** (Dec 18, `whats-new-tour`): `app.readable()`, for the card, Text view and tour descriptions
- **A tour waits at its first stop** (Dec 18, `tour-quiet-start`): no card on entry; Next pulses, and its first press shows stop 1 (`app.waiting`)
- **Select several waypoints** (Dec 18, `editing-batch`): Shift-click and Shift-drag, a ring and a small bar; move them or delete them as one write (`move-many`, `delete-waypoints`), one Undo
- **Messages have a line of their own at the foot** (Dec 19, `message-line-at-the-bottom`): `app.foot`, for failures in red, what just happened (`app.notice`) and hints; the top bar is one line high
- **Boxes packed together stay packed** (Dec 19, `tight-groups-stay-tight`): under 18 apart is a group, one piece to `arrange()` in any window (`groupsOf()`); a drop saves the places drawn (`placesAfter()`); `tests/groups.mjs`
- **A description on its box** (Dec 24, `description-on-the-box`): the card's **Show on box** / **Hide from box**, per waypoint, kept in the map (`showDescription`, `set-show-description`); neighbours make room on screen only; `tests/show-description.mjs`
- **Not ported from the React app** (bring back on demand): Reverse and Unpin on a link, setting "Opens" on an existing waypoint from elsewhere, make-room, Arrange around frame

---

## Reference files

The detail lives in `docs/agent/`. Read the one that fits before you act:

- **Before changing the viewer or the server**, read `declare/README.md` (what each feature does, the tests, the log) and the header of `server.mjs` (the routes and the records). `docs/agent/built-declare.md` says why each stage was built.
- **Before sharing a map, a change to a setting, or publishing**, read `docs/agent/operations.md`: local development, sharing a map through the repo, credential rotation, publishing to GitHub Pages.
- **Before designing or revising a map**, read `docs/patterns/README.md` (Story Shapes pattern library: spatial storytelling patterns, anti-patterns, and prior art).
- **For prior art**, `docs/agent/history/built-*.md` is the React app's record (map and card, tours, diagrams, links, sites and chrome), with the user's words. It describes code that is gone; read it for the reasoning, not as a guide to the files.
- **When you add a feature**, put its entry at the end of `docs/agent/built-declare.md` and one line for it in the Feature index here; describe it in `declare/README.md`.

<!-- COGNITIVE LAYER END -->

<!-- bram:start -->
@.claude/bram-conventions.md
<!-- bram:end -->
