# Research connections and the old backlog

Related work and papers, and the older "What to work on next" list, moved verbatim from CLAUDE.md.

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
