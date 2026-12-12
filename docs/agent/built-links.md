# Built: links

Link labels, drawing links, the link panel, end symbols, reconnecting ends and label size, moved verbatim from CLAUDE.md's "What is built and working".

- Edge labels showing relationships between waypoints
- Drag to connect waypoints with optional edge label prompt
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

- **Link vocabulary: socket and bar symbols, dotted and double lines** 
  (Dec 11, `link-vocabulary`; `app/lib/types.ts`, `WaypointGraph.tsx`, 
  `LinkDetail.tsx`). Studio's transcription write-up (brought by Jon) 
  needed *runs on*, *becomes*, *does not depend on* and *only when*; the 
  sound version ignoring corrections is "one of the best design points in 
  Studio, and today it can only live in prose." `EDGE_MARKERS` gains 
  **socket** (an open half-circle stroke past the line's end: *runs on*, at 
  the model or tool's end; "Socket (runs on)") and **bar** (a short 
  perpendicular stroke: *does not depend on*, at the end not read; "Bar 
  (does not depend on)"), each with a grey and an amber bridge `<marker>` 
  (`ct-marker-socket`, `ct-marker-bar`) sized like the others. `LINE_STYLES` 
  gains **dotted** (`stroke-dasharray` `0 <3 × stroke>` with round caps; 
  *only when…*, the condition as the label) and **double** (*becomes*: a 
  custom edge type `ct-double`, `DoubleEdge`, strokes the path three times 
  as wide in the line colour and draws a one-width stroke in the canvas 
  colour (`CANVAS_COLOR`, else white) on top, `path.ct-double-inner`; label, 
  markers, reconnect and clicks are the ordinary edge's; dimming, trail and 
  bridge style the line colour and width, so both strokes follow). The 
  panel's end rows have six buttons and the Line toggle reads Solid / 
  Dashed / Dotted / Double (rows wrap). No schema or API change (the 
  mappers check against the arrays). Conventions in CLAUDE.md's "Suggested 
  use of the link symbols". Covered by `tests/link-style.spec.ts` ✅

- **Links attach at facing sides on each diagram unless pinned there by 
  hand** (Dec 11, `link-sides-per-diagram`, Part B of 
  `labels-sides-arrange`; `prisma/schema.prisma`, migration 
  `20261211180000_add_edge_handles_diagram`, `app/lib/types.ts`, 
  `db-mappers.ts`, `app/api/edges/`, `WaypointGraph.tsx`, `LinkDetail.tsx`, 
  `CognitiveToursApp.tsx`, the reset, seed and restore code). A link stored 
  one pair of attachment points (Dec 9), and every diagram that drew it used 
  them; since waypoints appear on several diagrams and the frame box is the 
  parent's door, most links are drawn on more than one diagram with their 
  ends in different places. Jon, from Studio's write-up: "attach a link at 
  the sides of the two boxes that face each other, unless someone has pinned 
  the sides by hand." **Facing** (`facingSides` in `WaypointGraph.tsx`, the 
  `edgeSides` memo): on the diagram shown, from the two boxes' drawn 
  positions (the frame box's and appearances' included) and measured sizes, 
  if the horizontal gap between them is the larger the link runs between 
  the facing side middles (`right` → `left` or `left` → `right`), else 
  `bottom` → `top` or `top` → `bottom`; computed in the edge build, never 
  saved, so a dragged box re-picks its links' sides as it moves. (The 
  middles are all source-typed handles; React Flow's loose mode accepts a 
  source handle as an edge's target.) **Pinning is per diagram:** a new 
  nullable `Edge.handlesDiagramId`; the stored points are used only on that 
  diagram, and everywhere else the link faces. A hand reattach (an end grip 
  dragged) sends the moved end's point, the fixed end's point as drawn 
  (pinned or facing), the moved end's waypoint only if it is another one, 
  and `handlesDiagramId` = the diagram shown; a pin elsewhere moves here. A 
  newly drawn link records no points and no pin. Every existing link has a 
  null pin after the migration, so its stored points stop applying and it 
  faces everywhere until someone reattaches an end. **The link panel:** on 
  the diagram it is pinned on, a line "Sides pinned on this diagram · 
  Unpin" (`link-pinned`, `link-unpin`); Unpin PUTs `sourceHandle`, 
  `targetHandle` and `handlesDiagramId` as null (`unpinEdge`; `updateEdge` 
  now clears a field sent as null). **Reverse** swaps the ends; a pinned 
  link keeps its pin with each end's point, an unpinned one sends only its 
  ends. **API:** `POST /api/edges` and `PUT /api/edges/<id>` accept 
  `handlesDiagramId`, a known diagram or null/'' (400 otherwise; 
  `handlesDiagramData` in `db-mappers.ts`); `/api/data` returns it when set. 
  The nightly reset, `seed-from-backup.ts` and the restore SQL now carry it 
  and, with it, the Dec 9 style fields they had dropped (`startMarker`, 
  `endMarker`, `lineStyle`, `sourceHandle`, `targetHandle`), each `?? null`; 
  a site must have this migration before a restore SQL from the new script 
  is run on it. **Owner's step before the next release to `stable`:** run 
  the migration on every Turso database per `docs/agent/operations.md`; it 
  only adds a nullable column, so `stable` sites on the old code keep 
  working meanwhile. **Unchanged:** a reattach's waypoint change, the 
  self-loop and duplicate refusals, end symbols and line styles, the tour 
  trail and bridge. Covered by `tests/link-reconnect.spec.ts` (an unpinned 
  link faces; a reattach saves both points and the pin; a drawn link records 
  none; points pinned here are drawn, Unpin clears all three and the link 
  faces again; an unknown diagram is a 400) and `tests/diagrams.spec.ts` (a 
  link pinned on one diagram faces on another) ✅
