# Built: the map and the waypoint card

The canvas, waypoint types, the waypoint card and in-place editing, halos, make-room, undo, batch selection and the bottom-left stack, moved verbatim from CLAUDE.md's "What is built and working".

- Three-panel layout: graph (left), waypoint detail (right), tour bar (top)
- 8 waypoint types with colour coding
- filePath field on waypoints with clipboard copy and VS Code link
- Create, edit, delete waypoints and tours
- Filter/hide waypoints by type - toggle panel with active badge ✅
- Optional waypoint description — missing description currently shows an error; should fail gracefully (show nothing) ✅
- Search/filter bar on graph — graph is getting dense; need a way to find nodes quickly by name so added this, also has a filter by type! ✅
- Full map mode added — a view of the entire graph (not scoped to a single 
  tour), using existing type filters; button labels reworked to help the 
  UI tell a clearer story of graph vs. tour vs. full map ✅
- Waypoint panel restructured — Add Waypoint and Filter controls moved into 
  a fixed header inside the panel; panel is now collapsible with an 
  always-visible expand tab, auto-re-expands when switching tours. 
  Resolves the "hide in markdown view" concern differently than planned: 
  rather than force-hiding based on view mode, the user can collapse it 
  themselves when it's not useful, and it comes back automatically when 
  likely needed (tour switch). ✅
- Fixed a bug where the waypoint panel wrongly stayed hidden when 
  returning to full map ✅
- Search box moved to a compact top-right overlay on the canvas ✅
- Simplified empty-panel onboarding text ✅
- New waypoint type: Deprecated (black background, white text) ✅
- Select all / Select none buttons added to the waypoint type filter panel — 
  makes it fast to isolate a single type (e.g. clear all, then check just 
  "Feature" to see the feature map) instead of toggling 7 checkboxes 
  individually. ✅
  - Filter panel closes on click-away — any click outside the panel now 
  dismisses it, including on the graph canvas, nodes and edges (Oct 20; 
  reverses the earlier "fine as-is" call after testing as a student). 
  The canvas case had silently failed because React Flow's pan/zoom stops 
  `mousedown` bubbling; the listener in TourBar.tsx now uses a 
  capture-phase `pointerdown`. Covered by a Playwright test ✅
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
- Waypoint panel consistency pass (Session 14) — Edit/Delete/Add Waypoint 
  buttons moved to a pinned row at the top (was bottom); title font size 
  increased to match Tour Controls; "Select a tour to begin understanding, 
  or create a new one" text moved here from TourBar, shown in the 
  "Getting oriented" empty state. ✅
- Full map mode cleanup (Session 14) — returning to full map now clears 
  the selected waypoint (shows "Getting oriented" empty state instead of 
  a stale selection). ✅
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

- **Descriptions and notes render as Markdown** (Dec 11, 
  `markdown-descriptions`; `app/components/Markdown.tsx` new, 
  `WaypointDetail.tsx`, `react-markdown` 10.1.0 and `remark-gfm` 4.0.1, 
  pinned). Jon, on "Heard words": "We need markdown rendering in the 
  description." The card's description (`waypoint-description`) and, where 
  shown, Notes (`waypoint-notes`) are now a `div` holding `<Markdown>`: 
  paragraphs, bold, italic, code, bullet and numbered lists, GFM tables, 
  links. No raw HTML (react-markdown's default). Links open in a new tab 
  (`rel="noopener noreferrer"`) and stop the click, so a link doesn't open 
  the editor; a click anywhere else on the text still opens the in-place 
  editor on the raw Markdown. Styling is Tailwind child selectors on the 
  wrapper. **Behaviour change:** the text no longer uses `whitespace-pre-wrap`; 
  single newlines inside a paragraph are kept as line breaks (`whitespace-pre-line` 
  on `p`, no `remark-breaks`), but runs of spaces and indentation collapse as 
  in Markdown. Tour narratives, the Markdown view and exports are unchanged. 
  Covered by `tests/edit-in-place.spec.ts` ✅
