# Built: diagrams

The ADR 009 items: the diagram tree, doors, the frame box, appearances, the Diagrams menu and tours that cross diagrams, moved verbatim from CLAUDE.md's "What is built and working".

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

- **Arrange around frame** (Dec 11, `labels-sides-arrange` Part C; 
  `app/lib/arrange.ts` new, `CognitiveToursApp.tsx`). Jon, from Studio's 
  write-up: a new detail diagram should look right without hand 
  positioning. `arrangeAroundFrame(frameId, boxes, links)` is pure: boxes 
  linked to the frame go in one band under it (60 px gaps), **inputs** in a 
  column at the left, **outputs** in a row under the frame's centre, **runs 
  on** in a column at the right, other linked boxes after the outputs; 
  boxes not linked to the frame keep their relative layout as a block, 
  moved down only as far as needed to clear the band; `makeRoom` then 
  pushes aside anything still overlapping. **Roles come from the link 
  first:** the frame is the target = input, the frame is the source = 
  output, a `socket` end at the other box = runs on; label words 
  (feeds/reads/input, makes/becomes/writes, runs on) only break a tie when 
  the direction says nothing. The frame's position is computed (centred 
  above the mean centre of the boxes), so the layout is iterated until the 
  output row sits under where the frame will be drawn. **On request:** the 
  diagram's ⋯ menu has **Arrange around frame** (`diagram-arrange`) on a 
  diagram that has a frame; positions save as drags do (an appearance saves 
  its own position, never the home one) and one undo entry (`kind: 
  'moves'`, toast "Arranged around the frame.", ⌘/Ctrl-Z) restores them 
  all. Box sizes are read from the drawn nodes (180x60 if none). **Make a 
  diagram** calls the same function after its moves and before the descent, 
  not undoable; since the new door has no links yet, it arranges only if 
  links to the door exist, so it is mostly idle for now. **Not done:** the 
  automatic run after a one-action Show on…; never on load or on any other 
  edit. Covered by `tests/diagrams.spec.ts` ✅
