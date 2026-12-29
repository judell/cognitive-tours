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

**The verb first** (Dec 18, `editing-batch`). Jon: "put the verb first, then the thing: moved: Included toolkit files, not “Included toolkit files” — moved." Every line is now `verb: thing (detail)`: "retyped: First (Product → Goal)", "relabelled: link First → Third (“feeds” → “drives”)", "added: diagram New". A record changed in several ways has a line for each, so the subject's count is of changes, not records. The list from the journal, when there is no Git to compare with, reads the same way. These lines are also the commit's message.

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
- **`server.mjs`**: `set-crossed-out` and `replace-waypoint`, which does its three parts in one write or none. The Commit review says "crossed out: …" and "removed the X: …".
- **`app.declare`**: the X is drawn in `WaypointBox.draw`, under the words, so a title stays readable and nothing new takes a press. The fill is the type's at 40%, over white, in dark words whatever the type's.

Checked: `routes.mjs`, `cross-out.mjs`, and the rest of the viewer's checks.

## Not saved says why (Dec 18, `not-saved-says-why`)

Jon used **Cross out** on the Studio map while its server ran older code and the top bar said only "Not saved (rejected)": "what happened here?" The answer, `no route "set-crossed-out"`, was in the log.

- **The words.** `Writer` makes the message (`message`): the server's own reason ("Not saved: <reason>"); for a 404 whose reason begins `no route`, "Not saved. The server is older than this page: restart it, then reload."; for no answer, "Not saved. The server didn't answer."; else "Not saved (…)" as before. Any refusal the server words later, such as the undo's, shows through the same path.
- **The older-server message stays** (`older`) until the page is reloaded, even after a write that works; the others clear at the next write that works. The bar's text wraps in a narrow window; Text view says the same words.
- **`server.mjs` is unchanged**, so it works with servers already running; the log lines are unchanged.

Checked: `log.mjs` (each message; the older one stays, the others clear) and the viewer's checks.

## Links turn when a box is dropped; an end can go to another box (Dec 18, `editing-batch`)

A box dragged to the far side of its neighbour left its link on the old sides, looping back; the link put itself right only on a resize or reload. And to move one end of a link to another box (after a Replace, say) you deleted the link and drew it again, losing its label, symbols and line.

- **`faceLinks()`** is the part of `arrange()` that chooses each link's sides, now a method of its own: arrange() calls it, and so does a drop (`WaypointBox.onDragEnd`, after the move settles). It moves no box and saves nothing. It reads only the boxes' positions, so a drop that moves several boxes can call it once. The comment on `shownWatch` is corrected: a move changes only a position and no longer re-arranges.
- **`moveLinkEnds(edgeId, source, target)`** (`app.declare`, also called by Text view's From and To): one `set-link` carrying `source` and `target`, both sides chosen to face (as `addLink` does) and `handlesDiagramId: null`. A hand-attached link's handles are therefore dropped when an end moves: its pins described the old boxes. Pin again by dragging an end to a point. `LinkHandle`'s drop finds the box under the pointer as the link grip does; `app.landing` outlines it while held. Empty canvas, the other end's box, or (for the start) a box not at home on this diagram, put the end back, the last with a message.
- **`server.mjs`**: `set-link` takes `source` and `target`: unknown waypoint 404, a link to itself 400. When the new starting waypoint's home differs, the record moves to that file, fields and key order unchanged, in the same write. The Commit review says "moved the start: link … (“A” → “B”)" (a move between files reads as removed in one and added in the other).

- **A link set by hand turns too, when a drop turns it away** (`endsAfter()`). At first it stayed wherever it was put. Jon, trying it: "not happening". Four of the seven links on the Studio map's Overview had been set by hand, so the boxes he dragged had links that never turned. It now lets go when its points suited and no longer do, or when they didn't and the other box is on another side than before; a side chosen to point away survives a nudge. The `move` or `move-many` carries the new ends in `ends`, so the move and the links are one write and one undo. Two boxes moved together keep their links as they were.
- **Both ends are chosen together** (`endCost()`, `bestEnds()`, `fits()`). At first each end took the side toward the other box on its own, so two boxes 9 units apart were joined right to left by an S squeezed into the gap. Jon, with two screenshots: "suboptimal reattach bottom right was available and is better". Each of the 144 pairs of points now has a cost: length, turning, room ahead of each end, and large ones for pointing away, lying under the other box or crossing its own. The saved points stay unless the best pair is better by 195, a margin set by measuring: with it no link on this repo's map, Studio's or the fixture changed, and both of Jon's cases did.
- **A drop saves the ends it chooses** (`endsAfter()`). The margin also hid better points as a box was dragged round another, and Jon saw it: "it skips product top left in both directions". So a drop takes the best outright for its boxes' links. They have to be saved with the move, or a reload would put the old ones back; the spec's "nothing new is saved" no longer holds, and the Commit review lists such a link as re-attached.

Checked: `routes.mjs` (each end moved and moved back byte for byte, a move between files, refusals, the review's words), `links.mjs` (real pointer drags of a box and of each end, outline, put-back cases, the refusal).

## Select several waypoints (Dec 18, `editing-batch`, part D)

The viewer selected one thing at a time, so moving a group meant dragging its boxes one by one. The React version (`c202fbda3`) had a batch delete, and a bug that came with it (`3da748f4b`): the box whose card was open counted as selected, so stepping a tour showed "2 waypoints selected".

- **A card and a selection are never both there.** Selecting closes the card; whatever opens a card, a link or a tour ends the selection (`chosenWatch` in `app.declare`). A box merely looked at is never one of the selected, so that bug has nowhere to start.
- **A group drag** moves the other boxes by the dragged one's travel. On the drop, `movedMany` maps each back to its stored position as a single drag does, from that one travel, so a re-read of the map part way through can't leave a box out.
- **`server.mjs`**: `move-many` calls `move` for each, so positions at home and in an appearance are handled alike, and a refusal of any writes nothing. `delete-waypoints` takes everything in one pass: a link between two deleted boxes is removed once, and each stop keeps the index it had before any went, and one undo puts every file back byte for byte. The journal lists every waypoint's id, then the diagram's.
- **Not here:** copy and paste. **Open the map here** covers the case that raised it.

Checked: `routes.mjs`, `select.mjs` (a real pointer and held keys), and a real `server.mjs` on a scratch map: move, delete and undo, with the files compared.

## Full undo (Dec 18, `full-undo`)

Undo took back deletes only, the last 20, from a list in one browser tab. Jon: "full undo. see Bram-studio for a comprehensive approach that works will. it uses bram's sqlite and we can too". Studio's own server writes its `studio.db` (Bram's database route only reads), one row per edit with an `undone` mark, so `server.mjs` does the same with Node's built-in SQLite.

- **One mechanism, where the server writes.** `apply()` compares the files' records before and after a write and saves the difference as a row (`recordEdit`, `changesOf`). No route has undo code, and one added later is covered. `routes.mjs` reads the list of routes from `server.mjs` and fails if one isn't tried there.
- **Exact by checking.** As it records, the server puts the records back in memory and compares the text. Where that wouldn't give the same bytes (a file laid out or ordered by hand), or a file is made or deleted, the row keeps the file's whole text instead.
- **The order of the writes.** The row is added inside a transaction, the files are written, then it is committed. A failed file write puts back the files already written and leaves no row. A crash just before the commit leaves an edit with no row, or an undo not marked; that undo, asked for again, finds its records already back and marks them. The lock also makes two servers on one map take turns.
- **Refused by the record, not the file.** A hand edit beside the one being undone is kept. Going back several steps is all or nothing.
- **The viewer sends and re-reads.** An undo is a job in the writer's queue, behind the edits it follows; the map is then read again, as for a change made elsewhere. That replaced the tab's list, the `restore` route and the viewer's copy of its logic. A pick says how many steps its list showed, so one made from an old list is refused.
- **After Return the field still has the focus**, and a text field keeps ⌘Z for itself, so ⌘Z just after a new title undid letters, not the title. `MapField` gives the keys to the map once nothing typed is waiting.

- **A box's place in a reshaped window.** A position that changed in the record was drawn at its raw stored place, so in a reshaped window a dropped box jumped, and a move made elsewhere or undone scattered them all and left links turned. Now a dropped box stays where it is dropped, and any other change of position goes through `arrange()` (`WaypointBox.onChange`).

- **Selecting is undone too** (`picks`). Jon, trying it: "make undo cover all changes: move, select, everything". A selection isn't in the map's files, so the server's history isn't the place for it: the tab keeps its own list, each entry placed after the id of the edit it followed, and ⌘Z takes whichever is newer. While there are any, a step asked for during a save waits (`later`) until the edit has its id, so fast presses keep their order. After an edit is undone the selection is what it was then. `[viewer] op=undo-asked` logs each request: Jon's first trial left no undo in the log, and nothing to say whether the key had arrived.

Not done: a separate Redo button (⇧⌘Z or a dimmed row does it), and grouping of edits made close together.

Checked: `routes.mjs`, `undo.mjs`, the rest of the viewer's checks, the Pages build with its accessibility check, and a walk in Chromium against a server on a scratch map.

## "Try it" only where it can be tried (Dec 18, `whats-new-tour`)

The tour **What's new · decisions and actions** (this repo's map) ends many stops with a **Try it:** paragraph, which makes no sense on Pages, where nothing can be edited. Jon: "suppress try it in viewer-only mode". `app.readable()` drops a description's paragraphs that begin "Try it:" (bold or not) unless the map is editable; the card, Text view and a tour's description all read through it. The words stay in the file, and no field was added for them.

Checked: `edit.mjs`, `accessibility.mjs` (both modes), and the tour read view-only in a browser.

## Tour, a type, in place of Group (Dec 18, `tour-type`)

The door to **New in the viewer** was a Group whose arrow opened the diagram, leaving the reader to find the tour. Jon: "group is a bad type right now, means nothing. in this case it should be Tour and the link should go to the first waypoint on the tour." That box was the only Group on this repo's map, Studio's, the Declare workspace's and the fixture, so the type went and Tour took its place.

- **No new field.** The box opens a diagram, as any door does, and `goThrough()` goes to stop 1 of that diagram's first tour that has stops (`tourBehind()`), by its address, so Back returns. With no tour it opens the diagram. A diagram with several tours would need a field to choose; none does yet.
- **Back ends the tour.** Back from a tour used to end it only on the same diagram, so returning to the door left it running, card and all. Going from stop 1 to any bare diagram now ends it (`arrive()`); Forward takes it up again.
- **An old Group** keeps its word and the slate an unlisted type gets, without an icon.

Checked: `diagrams.mjs`, `accessibility.mjs`, `edit.mjs`, `routes.mjs`, the rest of the viewer's checks, and the box pressed in a browser on this map, editable and view-only.

## A tour waits at its first stop (Dec 18, `tour-quiet-start`)

Entering a tour put its first card over a diagram the reader had only just reached. Jon: "on entry to a tour the first waypoint's modal is intrusive. hide it and pulse the arrow to indicate it starts the tour."

- **One state, `waiting`:** a tour is being read and hasn't `begun`. Every way in at stop 1 sets it (`startTour()`, `arrive()`); Next, →, a stop's box or opening Text view clears it. The URL says `/1` before and after, so a reload waits again.
- **The first press shows stop 1,** not stop 2, so its words aren't skipped. Going back to stop 1 shows its card.
- **A press on the diagram doesn't end a waiting tour,** as it does a running one: there is no card to dismiss. Escape does.
- **The pulse** is a ring going out from the filled arrow, an `Animator` that repeats while it waits. The engine doesn't stop motion on its own for `prefers-reduced-motion`, so the ring is left out there.

**A Pages build failed on the commit before this one,** in `accessibility.mjs`, at a wait added with the Tour type. The engine's reading order for the canvas (`readsInOrder` in `runtime/src/semantics-dom.ts`) is found once and not again when a diagram's boxes are replaced, so `aria-owns` can name boxes that are gone, for good and not for an instant; timing decides. The check now sets aside that one fault, and says when it does. The fix belongs in the engine.

Checked: `tour.mjs` and the scripts that start a tour, `accessibility.mjs` (also with the CPU slowed), and the rest of the viewer's checks.

## Commits in the card's reader (Dec 18, `github-links-open-in-a-tab`)

Jon: "features in 2 architectures should link to their commits". GitHub refuses to be framed, so a commit link in a card would have opened an empty window. The first proposal sent every GitHub page that isn't a file to a new tab; Jon: "we can use our internal viewer for the commits?"

- **`readCommit()`** fetches the commit from GitHub's public API, which any page may read, and writes it as Markdown for the reader files already use. File names link to the file at that commit, which the reader already knew how to show.
- **No line-by-line changes.** The largest commit linked has 360,000 characters of them; **Open original** goes to GitHub.
- **Folders, issues and pull requests** open in a tab (`readCardLink()`).

The Feature cards on **New in the viewer** each end with their commits (`features-link-to-commits`).

Checked: `card-link-viewer.mjs` (a commit, a file from its list, one that can't be read, a folder), a real commit in Chromium and WebKit, and the rest of the viewer's checks.

## Boxes packed together stay packed (Dec 19, `tight-groups-stay-tight`)

Jon packed five boxes edge to edge, saved, published, and found them spread out: "should allow me to form and preserve this tight grouping, it gets lost when i save and publish". Two faults fed each other. `arrange()` pushed any two boxes 20 apart at every load. And a drop saved the old saved place plus the drag's travel, so a push was never counted: the file drifted from the screen with every tidying, until three of the five were saved on top of each other.

- **A group is inferred, not stored:** under 18 units apart in the file (`isTight()`), joined in a chain (`groupsOf()`). 18 and not 20, so two boxes that were pushed to 20 aren't taken for one. The arrangement reshapes a group's corner and carries its boxes along.
- **A drop saves the drawn places** (`placesAfter()`), and those of the other boxes the screen was showing elsewhere, when they are in the group, were, or lie under it both in the file and in the window. Nothing else is written, so a drop in a narrow window doesn't rewrite the layout.
- **Why `clearOf()`:** the reshaping scales corners, not gaps, so at a stretch of 1.2 two boxes drawn 40 apart can be 10 apart in the file, and would come back as a group. Such a drop is saved a few units off.
- **Boxes over each other** by more than 12 units are still pushed apart, and never joined in one group.

Compared before and after at five window sizes on this repo's map, the fixture, Studio's and the Declare workspace's: only **New in the viewer**, the diagram being packed, is drawn differently. No other diagram had boxes that near.

Checked: `groups.mjs`, `select.mjs`, `tour-width.mjs` and `write.mjs` (which had expected the travel alone, of one box), the five boxes packed in Chromium and WebKit on a scratch copy, reloaded and read view-only, and the rest of the viewer's checks.

## Stop numbers over every box (Dec 19, `stop-numbers-on-top`)

With boxes packed together, half the numbers on a tour were under the next box. Jon, with a screenshot: "numbers obscured here". A number was a child of its box, so any box drawn later covered it.

- **`StopNumber`**, one to a waypoint, is declared in the canvas after the boxes and links. It has its box's own place and size, with the badge hanging from its corner, so `fitToContent()`, `clampPan()` and the toolkit's reading order, which go over the canvas's children, find nothing new. `placeCard()` passes it over.
- **Not inside the box:** a narrow box has no room beside its type, and growing it when a tour starts would break up the packing.

Checked: `groups.mjs`, `tour.mjs`, `accessibility.mjs`, the group on this map in Chromium and WebKit at desktop and phone widths, and the rest of the viewer's checks.

## Every try at a link's end is logged (Dec 19, `log-link-drops`)

Jon, reattaching a link: "sometimes works across boxes sometimes not. if you can't see that let's instrument so you can". The history had the six drops that worked; one that comes to nothing left no trace, and the same drags made by a script all worked.

- **`link-grab`, `link-drop` and `link-miss`** in the map's log (README's Log vocabulary): what was pressed, where it was let go, where the end went, and why nowhere. Ids and numbers, no words.
- **The press is heard on the window, before anything answers it** (`watchPresses()`), so one that something else takes is seen too.
- How links behave is unchanged.

Checked: `log.mjs` (each outcome but `not-home` and `same-point`), `links.mjs` unchanged, and the rest of the viewer's checks.

## A link's end goes where it is let go near (Dec 19, `reach-links-on-a-tour`)

Jon: "in the editor when a tour is active i cannot reattach links", then "sometimes works across boxes sometimes not". The log (above) settled it in five drags: the three that failed were let go 3, 5 and 9 pixels **above** the box they were meant for, aimed at its top points, which sit on its outline. Another box counted only when the pointer was inside it, while the link's own box took anything within 14 pixels of a point. The tour had nothing to do with it.

- **`goalAt()`** decides for every box alike, while the ring is held and at the drop, so what is shown is what happens. The order: a point within 14 pixels; the box under or within 14 pixels; nowhere.
- **The link's own box has 4 pixels' start,** since in a packed group its point and the neighbour's can coincide, and a drop 3 pixels past used to jump to the neighbour.
- **A point of another box is kept,** set by hand (`handlesDiagramId`), where before the viewer always chose one. The link's other end stays if it was set by hand.
- **The ring snaps to the point and fills.** A mark on the box would have been under the ring.

Checked: `links.mjs` (each case, with and without a tour, what is marked against where it goes), `log.mjs`, Jon's three drops replayed in his window size in Chromium and WebKit, and the rest of the viewer's checks.

## A line at the foot for messages (Dec 19, `message-line-at-the-bottom`)

Messages were in the top bar, in whatever the trail and the toolbar left. Under a long trail that was a few letters wide: a hint stood ten lines tall, and the bar grew with it and pushed the diagram down. Jon: "that message is in a bad place. let's reserve a line at the bottom for messages".

- **`foot`** is always there, 28 high, and the canvas, the cards and the fit end above it, so no message moves the diagram. One message at a time: an undo that did nothing, a write that failed, what just happened, the hint.
- **The red ones are never cut.** They grow upward over the diagram; the others end in "…" and show whole on hover.
- **`notice`** took the place of the library's Toast, so confirmations have the same home.
- **`top`** is one line high whatever the trail's length.

Checked: `log.mjs` (what wins, what doesn't move), `undo`, `tour-edit`, `appear`, `commit` and `readonly`, which looked for messages elsewhere, `select` (in a window 28 taller, so a card doesn't cover the box it clicks next), a look at three widths in Chromium and WebKit, and the rest of the viewer's checks.

## Pages builds on upstream main again (Dec 19, `repin-declare-after-47`)

The pin was the fork's `7a74f77f`, from before upstream's `fcc9ec99` ("Rows share nothing", its issue 47), so the published viewer could still meet the constraint cycle at startup that it fixes. The workflow and the README's setup now name upstream main, `c05698186fe928fc784f722089e787a753994849`.

- **It has the fork's fixes this viewer needs:** issues 2, 3 and 4 went in upstream as PR 46 (`5bfdac49`). Left behind is `Table.showRow`, which the viewer doesn't use.
- **Not in it:** the fork's `2732d6af`, the canvas's reading order found again when boxes are replaced. So `accessibility.mjs` keeps its exception for that fault until a pin has the fix.
- **Still checked out from `judell/declarelang`,** which has no branch with this commit: GitHub serves it through the fork. The workflow's own fetch was tried and gave the same files as upstream.
- **The local editor isn't affected.** It runs on whatever `~/declarelang` has built.

Checked against a clean checkout of that commit: all 23 viewer scripts, `readonly`, `routes.mjs` (1767), the Pages build, `startup.mjs --smoke`, and `accessibility.mjs`, once at full speed and four times with the CPU slowed.

## Pages builds on upstream eb2b3c58, with the reading-order fix (Dec 22, `repin-pages-to-eb2b3c5`)

Upstream main moved to `eb2b3c58931665d03d58f7223e79cef296358be7`, which adds `bfd8d9fd` ("Update aria-owns reading order when a view's children change", upstream PR 48): the fork's `2732d6af`, taken in upstream. The workflow and the README's setup name it (`0b6502c`).

- **The accessibility exception is out.** `accessibility.mjs` no longer sets aside an `aria-owns` on the canvas that names only boxes that are gone; it fails on one, naming the cause.
- **Why that was safe:** a copy of the check with that assertion passed four times with the CPU slowed 6x, where the fault had shown before.
- **Still checked out from `judell/declarelang`,** which serves the commit by SHA.
- **The local editor isn't affected.** It runs on whatever `~/declarelang` has built; `studio-fixes` has the same fix as `2732d6af`.

Checked against a clean checkout of `eb2b3c58`: the Pages build, all 23 viewer scripts, `routes.mjs` (1767), and `accessibility.mjs` without the exception, once at full speed and four times with the CPU slowed; and the same check on `~/declarelang`'s own build.

## A description on its box (Dec 24, `description-on-the-box`)

Reading a description meant opening its card, one waypoint at a time. Jon: "the option to display the description without expanding a waypoint card".

- **Per waypoint, kept in the map,** not a switch for the whole diagram: descriptions run to about 400 characters (the longest 853), so all of them at once would swamp a layout made for titles. The author picks the few worth reading in place, and a reader sees the same.
- **`showDescription`** follows `crossedOut`: true at the record's end or absent, one route, one step to undo.
- **`wordsWatch`** arranges the boxes again when the words change the box's height. `shownWatch` doesn't see a change inside a record.
- **The words aren't selectable.** `pointerEvents = "none"` let a click through to the box, but a drag begun on the words selected text and the box stayed put.

Checked: `show-description.mjs` (the box holds every word, neighbours clear, no position saved, a press and a drag on the words, undo and redo, another diagram, view-only), `routes.mjs`, and the rest of the viewer's checks.

## Declare 0.9.0 (Dec 29, `upgrade-declare-to-v0.9.0`)

`~/declarelang` had moved to 0.9.0, whose new names stopped `app.declare` compiling, so the local editor was broken while Pages still built on `eb2b3c58`. Both are on 0.9.0 now (`d053d309`, upstream's release, which the fork serves).

- **New names, same behaviour:** `@theme.colorText` and its like for `provided("theme")`, `app.location.address`, `visible` and `open()` on popovers and dialogs, named values for cursors, weights and pointer rules. The schema `History` is `EditHistory`, since Declare has a class of that name. `accessibility.js` (Text view) and the check scripts read `app.location.address` too.
- **The type is pinned** on the App (`fontFamily = "sans-serif"`, `fontSize = 16`). 0.9.0 takes both from the theme, and a box is as big as its words: with the system's face some boxes grew by a line, which would loosen groups packed by hand in saved maps.
- **What looks different:** a standard text field is 8 shorter (the New diagram and New tour forms).
- **The toolkit** is copied from the fork's `ed1442e0a`, already moved to 0.9.0.

Checked: the same screens measured on the old engine and the new (diagram, card, form, Commit dialog), every viewer script, `routes.mjs`, and the Pages build with `accessibility.mjs` on a clean checkout of the pinned commit.

## Two fixes to Show on box (Dec 29, `show-on-box-fixes`)

- **The card's buttons wrap.** **Hide from box** ran past the edge of a narrow card. Jon: "label overrun". The check had looked at a wide window only; it now covers 1280 to 360.
- **A box showing its description is in no packed group** (`packable()`). Grown, it could come within 18 of a neighbour by chance, and the two were then kept touching.

Both were made in `images-beside-the-map`, dropped Dec 29 and kept in git stash.
