# Built: tours

How a tour is read and stepped (the dialog, docent narratives, the camera), the markdown view and exports, the tour editor and the Tours menu, moved verbatim from CLAUDE.md's "What is built and working".

- Tours with Next/Prev navigation and tour focus mode 
- Edge dimming fixed — both endpoints must be outside the active tour for an edge/label to dim ✅
- tours/ folder established for markdown tour exports ✅
- Docent mode — per-step narrative on tour stops, displayed in amber bar below tour bar ✅
- Markdown view for tours (toggle from tour bar) + dated snapshot export to tours/ folder (well manually) ✅
- VS Code links in markdown view — filePath should render as a clickable vscode://file/... link in TourMarkdownView, matching the behaviour in the detail panel ✅
- Alphabetical ordering in tour waypoint picker — make it easier to find waypoints when adding stops to a tour ✅
- Playwright test for docent mode amber bar ✅
- End-to-end docent feature tour ("Building Docent Mode — From Need to Test") ✅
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
- Markdown view field labels added: "What this is:", "Notes:", "Tour 
  Description:", "Where to next:"/"Next up:"  ✅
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
- Tour suspend/resume (Session 14) — selecting a graph node that isn't the 
  current tour stop while a tour is active now suspends the tour (Tour 
  Controls closes gracefully, Waypoint panel opens showing the clicked 
  node) rather than desyncing Tour Controls. A "Resume tour" button in the 
  Waypoint panel returns to the exact stop left off. Exit tour still fully 
  ends the tour during suspension. ✅
- Markdown view next-stop commentary recolored red → amber, matching 
  graph view. ✅
- Tour Controls text one more size larger (Nov 3), for projecting and 
  the demo video: every size in the panel stepped up together (stop 
  title text-lg, body and buttons text-base, small print text-sm), 
  after the Oct 21 step. Panel width unchanged; the Prev/Next/Exit row 
  still fits on one line ✅
- Tour editor shows where each bridge leads (Nov 5; TourBar.tsx). Each 
  stop's narrative box is headed "→ to stop N+1: <label>" (the last 
  stop's reads "Closing words (optional)") and updates on reorder; a 
  "Show description" toggle on each stop shows the waypoint's 
  description, read-only, while you write. Each stop has its type's 
  colour as a chip and a left border; markdown view shows the same 
  chip (exports stay plain text). Narrative data is unchanged. Covered 
  by a Playwright test ✅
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
  (Dec 11, `dimmed-link-labels`: a dimmed link keeps its label, faded 
  with its line (the label sits inside the edge's group, so `ct-dimmed` 
  fades it); and links between two stops of the active tour that are not 
  on the trail or bridge are `ct-tour-link`, 60 % opacity, from the 
  moment the tour is selected, before any stop is open. Unrelated links 
  stay `ct-dimmed` (20 %). A search's non-matching links keep faded 
  labels.)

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
