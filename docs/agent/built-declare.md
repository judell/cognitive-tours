# Built: the Declare viewer

Why each stage of the viewer and `server.mjs` was built. What a feature does now is in `declare/README.md`; the routes and records are in `server.mjs`'s header. The React app's record is in `history/`.

## Viewer, write server, commit-map (Dec 12, 02ae614)

A one-page viewer in Declare (`declare/`), a dependency-free `server.mjs` that serves the repo and takes edits, and the `commit-map` skill that turns the journal into commits. Why: the fewest moving parts (issue #1); the React app needed Node, npm and a build.

## Edits: words, waypoints, links, undo (Dec 12, 37e200e)

Title and description in place, double-click to add a waypoint, drag a grip to link, Delete, and Undo for deletes. Each edit is one route and one journal line. The server keeps the file format byte for byte, so a diff shows only what changed.

## Pages serves the viewer (Dec 12, 79b3bfa, `pages-from-home-repo`)

Pages uploads `declare/` as it is, with no build. The viewer reads a map from its home repo (`?repo=&map=&branch=`) through raw.githubusercontent.com, and the diagram list from the contents API. It is view-only wherever `server.mjs` doesn't answer `api/ping`. Why: a push of `maps/` is the whole publishing step.

## stack-menus (Dec 12, 66b7d8c)

A bottom-left stack with Diagrams, Tours, zoom and Fit, as the React app had. Later (Dec 13, f263cea) it became a quiet toolbar at the top right.

## waypoint-type (Dec 12, 0ec24b6)

A card pop-up sets a waypoint's type (`set-type`); every type has a colour. The `kinds` dataset in `app.declare` is where the colours are defined, and `WAYPOINT_TYPES` in `server.mjs` is where the types are.

## viewer-parity (Dec 13, ccf4608 and cbfee31)

The viewer caught up with what the React app did, so React could be retired (issue #4): doors and Opens, appearances, New diagram and rename, New tour and stops from the card, link end symbols and line styles, the log, the Commit review with the handoff to Bram's `commit-map` prompt. Jon's choices: quiet buttons ("dial down the size and emphasis"); a waypoint's card sits beside it, covering as little as it can; tour Prev and Next sit in the toolbar right of Tours.

## Not ported (to bring back on demand)

Batch selection and delete, Reverse and Unpin on a link, setting "Opens" on an existing waypoint from another diagram, make-room, Arrange around frame, the tab-return refresh (the 2-second ping replaces it).

## React retired (Dec 13, `retire-react`)

`app/`, the Playwright tests, `scripts/`, the Next.js config and `package.json` were removed. The React code is at 0ec24b6. `docs/agent/built-*.md` moved to `history/` unchanged. ADR 001 is superseded; ADR 010's decision stands, with `server.mjs` as the store.

## A tour stop has its own URL (Dec 13, `tour-stop-in-url`)

Jon: "We should absolutely be able to refer anyone into any step of a tour. However, refreshing that URL loses the position in the tour."

While a tour runs, `location` is `<diagram>/<tour>/<stop number>`. Declare's `location` is "the app's shareable coordinates", and a stop is exactly that. Opening such a URL (a reload, a link, Back or Forward) starts the tour at that stop; ending the tour leaves the bare diagram; a tour or stop that isn't there opens the bare diagram. Back steps back through the tour, and from the first stop leaves it.

To make this work without a diagram list (under `verify`, or on Pages when the contents API's limit is reached), the viewer now always loads the root, `d-map`, after the diagram in the address, so a tour kept above that diagram, and the trail, are there. `tests/tour.mjs` checks the URL at every stop, a reload at stop 7, Back and Forward, and three bad links.

## A tour at any width; the diagram adapts to the window (Dec 14, `tour-layout-at-any-width`)

A survey first, read-only: headless Chrome stepped every tour of both maps (this repo's two, Bram Studio's one) with ArrowRight at 360, 414, 600, 768, 1024, 1280 and 1680 px, a screenshot and a measurement at every stop. Phone widths were unreadable: the tour fitted the whole diagram, zoom 0.32–0.47, the card over the stop at 20 stops; at 600 the card sat past the window's edge; the bar's hint wrapped to five lines at 360.

The fix, in `app.declare`: under 720 px the card docks under the map, which ends above it; a tour fits no smaller than 0.75 and no larger than full size, and brings a stop into view only when it is out of it (`revealStop`, `clampPan`: the diagram's edge stays at the canvas's edge); the narrow bar's line on a tour is just "View only". `tests/tour-width.mjs` walks the fixture tour at five widths, and `tour.mjs` and `readonly.mjs` were adjusted; `write.mjs` now compares a move's request to the stored position.

And Jon's request, with a screenshot of the left half of "the two architectures": "I have arranged the left half of the two architectures in a pleasing configuration. If I resize the window, there's a different pleasing configuration that needs to be found. Pleasing has to do with a bit of casual asymmetry and a winding flow. Do your best to make that happen at any window size. It may involve links being reconnected … as well as waypoints moved around. And comfortable buffers between items maintained. And optimal use of screen real estate." Done as a view-time arrangement, never a write (`arrange()`): the stored layout reshaped toward the window's proportions with its ordering and winding kept, boxes pushed apart to a 20 px buffer, a link's end re-attached where the author's side no longer faces the other box; the least of five degrees of reshaping whose fit zoom is within 5 % of the best, and a layout that fits whole at full size stands as drawn. The reshaping is about the stored origin, so a drag of one box moves no other, and a drag or a double-click is mapped back to the stored layout (`toStored`). The "Layout adjustment, not auto-layout" decision stands: the files never change for a resize, and the author's layout is what is reshaped.

## Cards: quieter, smaller, with a − / + for the text (Dec 14, `card-typography-and-text-size`)

Jon, with a screenshot of the tour card at stop 5 of "Then · Deploy a team site": "The typography is really poor in modals. Make it quieter and a bit smaller. Also add a plus/minus for the font. Small and subtle. Whose setting is remembered across the session in all modals." The waypoint's card, the link card and the Commit review set their sizes through `app.ts(n)`, a size as written scaled by one setting, `textSize` (five steps, 0.85 to 1.2); two `TextStep` buttons (a `Quiet` made 22 px high, 12 px, muted) on the card's header step it, and `keptTextStep`/`storeTextStep` keep it in local storage beside the kept views. `tests/view.mjs` checks the sizes at rest, the stepping, the setting back after a reload, and that nothing is written.


## The Commit review says what changed (Dec 14, `commit-review-says-what-changed`)

Jon, of a review reading "Edited waypoints — “Enable a team to publish a map”, “Publish map files”" (two retypes): "I don't have enough information here to know what I would be committing." `describeDiagram` in `server.mjs` compared each record with `HEAD` and sorted it into Added, Removed, Moved, Renamed or Edited; now `describeChange` names the fields that differ, record by record, newest first by the journal: short values as before → after, a description as edited with its word count, a move as "moved", a tour's stops by name. `tests/routes.mjs` reads a retype, a description, a retitle, an added waypoint, link and tour, a link's label, symbol and line, and a tour's stops back as their own lines.

## Persona, and an icon for every type (Dec 17, `persona-type-and-icons`)

Jon, starting the Studio map again from its home page: "This starts with personas, like I have a screen recording and I want to edit / annotate, or I have an mp3 or mp4 of a podcast and I want to edit, annotate and publish. or i want to add a new genre, say slideshow. we need a Persona type so let's add one. and i would like the cards to have icons from lucide". Persona is the first of the 16 types in `WAYPOINT_TYPES` (`server.mjs`) and the `kinds` dataset (`app.declare`), tan. The icons are the React app's (`app/lib/waypoint-icons.tsx` at 0ec24b6), except that User now means Persona and User Need has HandHelping. Declare's canvas takes no SVG path string, so `tracePaths` reads lucide's path data, kept in `kinds`, and `TypeIcon` draws it; a box is 16 px wider where its type's name sets its width.

The type ADR is now Decision (Jon: "adr (let's rename to decision)"). Map files aren't rewritten: two of the five that hold the old word are in Bram Studio's repo and two in the frozen fixture, so the viewer reads `ADR` as Decision as it loads a file (`renamedTypes`).

## Delete diagram (Dec 17, `delete-diagram`)

Jon, while noodling on candidate opening layouts for Bram Studio: "can i delete diagrams?" Added `POST /declare/api/delete-diagram` in `server.mjs`, **Diagrams → Delete diagram** in `declare/app.declare` (mirroring **Tours → Delete tour**, disabled on Overview), and a **Delete diagram** button in Text view (`declare/accessibility.js`). Unlike the retired React app, deleting a non-empty diagram is allowed directly: it removes `<id>.json`, clears `opensDiagramId` on any doors pointing to it, cleans up cross-diagram appearances/links/tour stops referencing its waypoints, navigates up to its parent, and returns a full `removed` payload so **Undo** (`restore`) puts the file and doors back byte-for-byte.

## Open the map here (Dec 18, `opening-diagram`)

Jon, choosing among five candidate opening diagrams for Bram Studio: "i want to make D the overview and we lack a way to do that … change which diagram serves as the opener". The root was the file `d-map.json`, by name, in the viewer and the server. Now a map opens on the diagram whose record is marked `"opensMap":true`, or on `d-map` when none is: `POST /declare/api/set-opening { diagramId }` marks one and unmarks the rest (never `d-map`, so setting it back leaves the files as they were), **Diagrams → Open the map here** sends it, and Text view has the same button. `rootId` in `app.declare` replaces the literal `d-map` in the tree, the trail and Delete diagram; `delete-diagram` refuses the opening diagram, whichever it is, so the old overview can go.

A separate `map.json` was proposed first and dropped before any code: every `*.json` in a map folder is read as a diagram (by `readFiles`, the diagram list, the Commit review and the Pages listing). Doors that open the new root are left alone, not cleared: the root is treated as having no parent, and such a door keeps the opener reachable where there is no diagram list.

An address that names no diagram now waits for the diagram list before loading anything and shows nothing until the map is in, so a map whose `d-map` is gone isn't asked for it and the old overview doesn't flash by. `tests/routes.mjs` checks the route. The viewer's side was checked by hand in headless Chrome against a scratch copy of the Studio map, not by a `verify` script: on Dec 18 the `verify` in `~/declarelang` (5de9cfc8) answered 404 for `/maps/…`, for the unchanged viewer too, so no viewer script could run.

## A deleted diagram isn't read again; a failed read is logged (Dec 18, `deleted-diagram-read-again`)

Jon, with a screenshot of "Couldn't read the map: ../maps/studio/d-opening-c.json" after deleting diagrams: "are the could not read map errors logged?" They weren't, and the error was Delete diagram's. The viewer loads every diagram on the list it fetched when the page loaded; a deleted one is still on that list, so `wanted` named it the moment it left the atlas. Reproduced in headless Chrome on a scratch copy of the fixture: when the request beat the server's unlink it answered 200 and the diagram came back as a ghost (a second delete then refused 404, in the Studio log on Dec 17 and 18); when it lost, the canvas said "Couldn't read the map". Now `gone` holds the diagrams deleted since the page loaded, `wanted` leaves them out, and Undo takes a diagram off it. Going back to a deleted diagram says "This diagram isn't in the map: it was deleted. Undo brings it back."

A failed read is one log line, `[viewer] op=read-failed file=… why=…` (the `loader`'s `onError`).

Every delete also raised an uncaught engine error, "Cannot read properties of undefined (reading 'slots')" (seen as "Script error." in the Studio log at **Open the map here**): the Diagrams menu's own rows changed while it was closing. Both picks now run after the menu has settled (`afterSettle`), and the error is gone. Checked in headless Chrome: delete, no request for the file, no error, Undo, files byte for byte as they were.

## Undo is an icon that opens the stack; no Saved notice (Dec 18, `undo-stack-menu`)

Jon: "lose the saved notice. make undo an icon, on click it opens a stack of undoable steps briefly named, hovering each says more, can select anywhere in the stack to undo to that point". The top bar's green "Saved" / "Saving…" went; a failed write still says "Not saved (…)". The **Undo delete** text button became a `Glyph` in the toolbar (`shape = "undo"`, lucide Undo2) that opens `undoMenu`, a `Popover` of `UndoRow`s over the `undoRows` dataset, newest first. Each remembered step now carries its name (the toast's words), a time and the diagram it was made on (`remember`); `undoTip` composes the tooltip from what was removed. `undoHover` is the row under the pointer, so every row a pick would take is marked, and the list's heading says "Undo these N steps". `undoTo(count)` folds the steps into the atlas in one set and sends one `restore` each, newest first; the pick runs after the popover has closed (`afterSettle`), as it changes the list's own rows.

The stack is still deletes only, the last 20, kept for the tab. Checked in headless Chrome on a scratch copy of the fixture: three diagrams deleted, the stack opened, the oldest picked, three restores, the files byte for byte as they were, no page error. `tests/edit.mjs` now calls `app.undo` where it clicked the old button (not run: `verify` doesn't serve the map files in this checkout).

## A runner for the viewer's checks (Dec 18, `declare-on-upstream-main`)

Started as "be on Declare main": upstream took the local fixes (PR #44, 6f91ddd4), and this viewer needs none of what stayed local (`Table.showRow`, the media fix, the explainers toolkit). A clean checkout of upstream main (eb4437cf, `~/declarelang-main`) builds the viewer. The item was narrowed before the Pages pin moved: the workflow's own Playwright check wasn't run against it.

What landed is `declare/tests/run-verify.sh`. The `verify` scripts had been run directly on `declare/app.declare` all day and failed at once, read as "verify doesn't work here"; the README's last paragraph already said to run them through a link inside the Declare tree. The runner does that. With it: 12 of 17 pass on upstream main; `diagrams` and `log` had their expectations brought up to today's changes (the Open the map here item, the boot line's empty diagram); `doors`, `menus`, `tour-edit` and `fit` had drifted from the viewer before today (three checked on the older checkout too); `diagrams` then stops where the engine throws retiring the breadcrumb's rename field, the same "reading 'slots'" error as on Delete diagram.

During these runs WindowServer was killed (11:04, at its Mach port limit after 17 days up). Measured afterwards: one run adds about 180 ports while its kept browser lives and gives them back when it exits. Stop the kept browser after a batch.

## The viewer's checks pass again; the breadcrumb reworked (Dec 18, `viewer-checks-drift`)

Five of 17 `verify` scripts failed, and nobody had seen it because they weren't being run. Each traced to where script and viewer parted:

- **`fit`: the script.** The card header's `crowded` line went on purpose with the quieter cards (4f75c43, Dec 14); the script still read it.
- **`tour-edit`: the script.** Opening a waypoint off the tour pauses the tour, with **Back to tour**, since 838ca6f (Dec 13); the script expected it ended.
- **`doors`, `menus`: the viewer, around an engine defect.** A crumb that became a link after it was built (the root, on going through a door) got an `<a>` with no accessible name; one built as a link has it. So a reader walking down from the overview heard an unnamed link. `Crumb` now has two views, a linked name and a plain one, so a link is a link from the start.
- **`diagrams`: the viewer, around an engine error.** The rename field lived in the last crumb's row and the engine threw as it was retired with the row ("reading 'slots'", the uncaught error first seen on Delete diagram). There is now one field after the rows, `app.top.crumbs.name`; `renameOf` remembers the diagram an edit began on.
- **`readonly`** (run by hand) waited too little: since the Open the map here item an address that names no diagram makes two requests in turn.

All 17 passed on Declare main (eb4437cf), with `readonly`, the Pages check (`accessibility.mjs`) and `routes.mjs`. Both engine defects are filed on the fork with small reproductions: judell/declarelang issues 2 (the link's name) and 3 (the retired field).

## The local editor runs on the Declare checkout's engine (Dec 18, `engine-from-local-checkout`)

Jon: "our work is pushing declare hard, this experimental repo should use our best current work at ~/declarelang both for editing and viewing." Until now the local page ran upstream's published engine, or a compiled page with whichever engine built it last, so a fix made in `~/declarelang` (the link ghosts of fork issue 4, found the same day) could not be seen here until upstream published it.

- **`server.mjs`** serves `declare/index.html` with the engine's address replaced by `/declare-engine/bundles/declare-boot.js` when the checkout (`DECLARE_HOME`, or `../declarelang`) has built bundles, and serves the checkout under `/declare-engine/`: only `bundles/`, `library/`, `runtime/` and `assets/`, no dotfile, never cached. The checkout's layout is kept because the engine finds its library and workers beside itself.
- **The route's name.** It was `/__declare/` at first, and the page then failed in Bram's app pane ("Cognitive Tours couldn't start"): the pane shows the app at `bramapp://localhost` and keeps paths beginning with `__` for Bram. A headless load straight from port 8300 had passed, so check a change to how the page loads in the pane too.
- **The compiled page is passed over** in that case; `--compiled` asks for it (`declare/tests/startup.mjs` does, since it times the page Pages ships). The cost is a slower first paint locally: the app is compiled in the browser.
- **The service worker.** On a host that is not Declare's own dev server the engine registers `../service-worker.js`, which caches the engine's files. `/declare-engine/service-worker.js` answers with a worker that unregisters itself. The engine's marker for "under a server" (`window.declare-engineServer`) was not used: it also sends compiling to the server.
- **The start line** names the engine and when its bundles were built, on the console and in `op=start`.
- **Viewing** is the other half, `pages-engine-from-fork`: the Pages workflow builds with `judell/declarelang` at a pinned commit (`7a74f77f`, upstream main plus the fixes for fork issues 2, 3 and 4).

Checked: `routes.mjs` (17 new checks, a scratch folder standing in for the checkout), all 17 viewer checks on `~/declarelang` at `7a74f77f`, and a headless load of the fixture map that fetched every engine file from `/declare-engine/` and nothing from the network.

## Issue, Branch, Worktree and Pull Request types (Dec 18, `git-work-types`)

Jon: "need new types: pull request, worktree, issue, branch". Nothing in the 16 types named a piece of work in git or on the forge. The four sit after Test and before Risk, in the order work usually moves, in both lists (`WAYPOINT_TYPES` in `server.mjs`, `kinds` in `app.declare`), with lucide's Ticket, GitBranch, FolderGit2 and GitPullRequest. (Issue had CircleDot, GitHub's open-issue mark, for an hour; Jon: "issue icon seems weird?" At 12 px it looked like a radio button. `issue-ticket-icon`.) No map file changes. A waypoint of these types holds no link to the real issue or pull request and shows no live state; a description can carry the URL. Suggested links are in `CLAUDE.md`'s ontology.

## The breadcrumb's two workarounds are out (Dec 18)

Jon: "Remove workarounds? Just do it." The fork's engine has the fixes for its issues 2 (a link set late had no name) and 3 (a field retired with its row threw), so `Crumb` is one name and one field again, as before `viewer-checks-drift`: no second name view, no field after the rows, no `renameOf`. This needs the fork's engine: upstream's published one may still throw.

It also mended something nobody had reported. With the field outside the rows, a name half typed was lost, with no word, on leaving by the browser's Back, by a door or for a diagram elsewhere; only a click on a link in the trail saved it. In the row, every way out saves it to the diagram it was typed on. `tests/rename.mjs` checks the four.

## Repo, a type (Dec 18)

Jon: "also add a new type: repo." A git repository, between Test and Issue, so it heads the git types. Orange (`#fed7aa`), lucide's BookMarked: GitHub's mark for a repo is a book, and lucide's FolderGit is too close to Worktree's FolderGit2 at 12 px. 21 types now.

## A link's curve fits the gap (Dec 18, `link-curves-fit-the-gap`)

Jon, on the `~/declarelang` workspace map, where the link from issue #3 to PR #46 swung across the one from #4: "lines should not cross". The toolkit's `FlowEdge` sends a curve out of each box by 35% of the link's length (at least 40), however little room there is that way. #3 stood about 600 to the side of the pull request and 93 above it, so the curve dived some 215 below one and came in from 215 above the other.

`MapLink` now sets its own control points: out by the smaller of that and half the gap ahead, never under 16. With the other end level or behind, as before, since the curve has to loop round. `FlowEdge` is left as it was copied from Declare's toolkit, which has the same flaw.

Measured on positions read from the running viewer (the workspace, Studio, fixture and architecture maps at three window sizes: 30 views, 192 links): 5 crossings and 1 link over a box before, none after. The workspace map gained boxes while this was being built; on that version, 8 before and 3 after, the same pair at each size: Cognitive Tours stands inside a ring of linked boxes and its new link goes to a box outside it. It is not a router: where the boxes' places make links cross, they cross. `tests/link-curves.mjs` fails on the old curve.

## The curve rule comes from the toolkit (Dec 18, `issue-7-toolkit-catch-up`)

Declare's toolkit took the rule of `link-curves-fit-the-gap` into `FlowEdge` (issue 7; `76537292` on `studio-fixes`), so the newer `flow.declare` is pasted over the old copy and `MapLink` has no `c1`, `c2` or `out` of its own. One line of the copy stays ours: no pulse under reduced motion. `steps.declare` hadn't changed. Every link in the fixture and architecture maps keeps the same curve, compared point by point at three window sizes.

## The toolkit is included, not pasted (Dec 18, `include-the-toolkit`)

Declare's flow toolkit had been pasted into the top of `app.declare`, about 540 lines. It was pasted because `include` looked for files beside the engine, not beside the program, when the two came from different sites (tested Dec 12). Upstream fixed that in `6f91ddd4` (PR #44), and both our engine and the Pages pin have it. The Declare session confirmed that a relative `include` is supported.

Now `declare/toolkit/flow.declare` and `steps.declare` are byte-for-byte copies from `apps/explainers/toolkit/` on `studio-fixes`, at `76537292`, and `app.declare` includes them. Updating is a file copy, and `diff` shows whether we are behind; `run-verify.sh` prints a note when we are. Our one edit to the copy, no pulse under reduced motion, is dropped: `MapLink` has its own `draw` and never draws a pulse.

The build check had to change. The old one digested `app.declare` alone, so a changed toolkit file left a stale build looking current. `build.mjs` now keeps the file entries of the compiler's `closure.entries` that lie under `declare/`, leaves out Declare's own library, and records one digest, the bundle's name and the paths in `dist/.local`. The digest includes each file's length, so bytes moved from one file to the next change it. `compiledPage()` returns null for a changed or missing file and for the old two-field form.

Checked: the 19 viewer scripts, `routes.mjs`, the build and `accessibility.mjs`, the stale check (fresh, edited toolkit file, restored, old form), every link of the fixture and architecture maps drawn the same as before, and the page loading from `server.mjs` with the checkout's engine and with `--compiled`. Bram's app pane was not tried.

## A reattached link stays put (Dec 18, `link-reattach-saves`)

Jon: "link reattachments are not surviving reload". Two causes. Dragging a link's end set the side on screen and sent nothing, since the viewer's first version (`02ae614`). And `arrange()`, which runs at each load and resize, picks a side that faces the other box wherever the link's own doesn't, so a side chosen on purpose could change even if it were saved.

Now the drag saves (`pinLink`): both ends as drawn, and `handlesDiagramId`, the diagram it was done on, the field the React app used for the same thing. `arrange()` leaves a link alone on that diagram; elsewhere, and for links nobody has reattached, sides are chosen to face as before. `set-link` takes the three fields. Links pinned in the React app's day (11 in the fixture, 2 in Studio's map) are pinned again.

Not ported: Unpin, and moving an end to another box. Seen on the way and left alone: moving a box doesn't turn its unpinned links until the layout is next found (a resize or a reload).

Checked: `links.mjs` (a real drag to a side that doesn't face, then a box moved and the window changed), `routes.mjs`, and a drag, save and reload at two widths against a real `server.mjs` on a scratch map.

## Commit commits (Dec 18, `commit-map-directly`)

Jon: "we need to streamline the commit for a changed map. let's skip the worklist it is too much ceremony. on the commit button's modal, instead of ask the agent, just 'commit'". The dialog already listed every change; what followed (a staged message, an agent's batches, a Worklist item each, and for another repo's map that repo's own session) was the ceremony.

- **`server.mjs`**: `commit-review` adds the repo, the branch, and a digest of the map's files, the branch and its head. `POST api/commit { digest }` takes its turn in the write queue, refuses if the digest no longer holds, and runs `git commit -- <the map's files>`, which leaves the rest of the index alone. New files are added first and taken out again if git refuses. The journal is emptied after.
- **`app.declare`**: the dialog's second button is **Commit**. A Declare dialog closes as its button is picked, so a refusal opens it again with the reason and the list read afresh.
- **Gone**, with nothing else using them: the handoff through Bram's doorway (`stageDoorway`, the script in `index.html`), the `commit-map` prompt in `.bram.json` and `docs/prompts/commit-map.md`.
- **Added while building:** a title such as "fixes #4" is written "fixes issue #4" in the message, since a push would otherwise close that issue; and with no branch checked out, the dialog warns and offers no Commit.

A server started before this has no `api/commit` and sends no digest, so the dialog shows the list with no Commit and says to restart it (Jon met it without those words: "nothing here says 'already committed' but i guess it was? how?").

Checked: `routes.mjs` (real commits in a scratch repo, refusals, a failing hook, other staged files untouched), `commit.mjs`, `commit-state.mjs`, and the real page committing through a real server in a scratch repo.

## Cross out and Replace (Dec 18, `cross-out-and-replace`)

The workspace map still showed "Pasted copy of the toolkit" after `b2783ab` made it included files, and the Work in Flight pattern had left open whether such a map is updated or kept as a record. Jon: "it would be cool to cover it with a big red X and put its replacement next to it. how can we enable that for waypoints in general?"

- **A mark, not a type.** The **Deprecated** type was the nearest thing, but it takes the place of the waypoint's own type. `crossedOut: true` sits beside the type, so a crossed-out Code Component still says it is one. Deprecated stays for now; no map here uses it.
- **The replacement is an ordinary waypoint and an ordinary link** labelled "replaced by", with no field naming it. So one thing can be replaced by two, or two by one, and a box that already exists can be linked by hand.
- **`server.mjs`**: `set-crossed-out` and `replace-waypoint`, which does its three parts in one write or none. The Commit review says "crossed out" and "X removed".
- **`app.declare`**: the X is drawn in `WaypointBox.draw`, under the words, so a title stays readable and nothing new takes a press. The fill is the type's at 40%, over white, in dark words whatever the type's.

Checked: `routes.mjs`, `cross-out.mjs`, and the rest of the viewer's checks.
