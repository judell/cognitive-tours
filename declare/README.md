# Declare viewer (experimental)

A static viewer for a map (`maps/architecture/` by default), written in [Declare](https://davidtemkin.github.io/declarelang/). Served by `server.mjs` it is also an editor. Any other file server gives a view-only map.

## Text view

Choose **Text view** at the upper left, or press Tab and Enter on arrival. To share a link that opens directly in Text view, put `view=text` in the query before the diagram or stop. For example, [open the second stop of the architecture tour locally](http://127.0.0.1:8300/declare/?map=architecture&view=text#d-map/t-map/2). The map and Text view share the same selection and URL. Escape or **Back to map** returns to the diagram.

- Choose **Large** or **Extra large** under **Text size**. This browser remembers your choice when storage is available. Browser zoom and find also work.
- Jump to **Tours**, expand a tour and choose any numbered stop. Use **Previous stop**, **Next stop** and browser Back or Forward. Choosing another waypoint pauses the tour until you select **Back to tour**.
- **Waypoints** lists names, types and doors to other diagrams. **Connections** gives both endpoints, the label, symbols and line style, including connections without labels. Select either endpoint to read about it. **Diagrams** includes diagrams without doors.
- In a local editor, **Edit map** lets you add a waypoint, create diagrams and tours, undo a deletion or review changes. **Edit waypoint** lets you type positions and choose a link destination without dragging. **Edit connection** includes line styles and attachment points. Moving a link attachment on either view lasts until reload. Submit each form to save its changes. Check the status for a refused write.

Text view uses native HTML headings, lists, links, controls and a modal dialog. It renders simple Markdown links, strong text and inline code in descriptions. More complex Markdown remains plain text. The visual diagram continues to use Declare’s DOM renderer. Keep DOM accessibility enabled in production builds.

### Accessibility checks

From the repository root, follow [Faster first launch](../README.md#faster-first-launch) to set up Declare, Playwright and axe-core, then run

    node declare/build.mjs
    node declare/tests/accessibility.mjs

The test intercepts all requests and uses a small in-memory map. It checks keyboard navigation, editing, text scaling at 320 CSS pixels, history, dialog focus, deep links and selected WCAG 2.2 A and AA rules with axe-core in Chromium. It exercises both the diagram and Text view. No server or real map is needed.

These checks cover a sample of states. For manual review, use a disposable copy of a map.

1. With VoiceOver and Safari or NVDA and Firefox, navigate headings and lists. Check that the stop number, waypoint, connections and save results are announced in context. Confirm that background controls are unavailable in the dialog and focus returns on close.
2. At 200% and 400% browser zoom, check long descriptions, links, and forms with larger default fonts and increased line spacing. Try forced colors, increased contrast and reduced motion. Check that focus remains visible and all text wraps in Text view.
3. With the keyboard alone, follow a door, go back, start a tour, open a shared stop and visit a linked document. Add, position and connect waypoints. Edit a tour, delete a waypoint, undo it and test a refused save. Repeat with a screen magnifier and touch.

Real assistive technology, touch devices and the full range of maps still need manual review. The automated checks alone cannot establish WCAG conformance.

## Run it

Bram runs it as this project's app (`.bram.json`'s `server` block): it starts with Bram, and the top bar's **app** button opens it. Run one server at a time, since two would write the same files. Without Bram, from the repo root:

    node server.mjs --map maps/architecture        # --port 8301 if 8300 is busy

then open <http://127.0.0.1:8300/declare/>. The map is read in place from `../maps/<map>/` beside `declare/` (the `base` attribute on the App in `app.declare`), where `<map>` is the page's `?map=`, `architecture` when there is none; so serve the repo root, not `declare/`. Edits land in the real map folder and are journalled in its git-ignored `.journal.jsonl`; the `commit-map` skill turns them into commits. Any plain file server (`python3 -m http.server 8300`) shows the map without saving.

**A map anywhere.** `--map` may name any folder, in this repo or not (`--map ~/other-repo/maps/architecture`). The server serves it at `/maps/<folder name>/`, so the viewer reads the folder the server writes, and prints the page's address with `?map=<folder name>` when that isn't `architecture`. A folder that isn't there is made, and a map with no `d-map.json` gets an empty Overview (so every map has a root diagram). A page whose `?map=` isn't the server's map is view-only, so it can't write into the wrong folder.

## On GitHub Pages

Pages publishes the precompiled `declare/dist/` from `.github/workflows/pages.yml`. The local server uses the compiled viewer when current and falls back to compiling `app.declare` in the browser otherwise. Run `node declare/build.mjs` after changes to rebuild for distribution. See [Faster first launch](../README.md#faster-first-launch) for setup. On Pages and on any server that doesn't answer `GET api/ping`, the viewer offers only reading controls. It reads each map from its home repo through raw.githubusercontent.com when the page opens.

    https://judell.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>[&branch=<b>]#<diagram id>[/<tour id>/<stop>]

While a tour runs, the address names the stop too (`#<diagram id>/<tour id>/<stop number>`, counted from 1), so a reload or a link handed to someone opens that tour at that stop. Back and Forward step through the tour; ending it leaves just the diagram. A tour or stop that isn't there opens the bare diagram.

`branch` defaults to `main`. With no `?repo=`, Pages shows this repo's `architecture` map. Which diagrams the map has comes from GitHub's contents API (`api.github.com/repos/<owner>/<name>/contents/maps/<folder>?ref=<branch>`), one unauthenticated request per page load, within GitHub's 60 an hour per visitor; if it fails, the viewer loads the diagram in the address, the root (`d-map`), and every diagram their doors reach. A push to the map's repo shows within raw.githubusercontent.com's caching (a few minutes), with no build. A repo or map that isn't there shows a "Couldn't read map…" line instead of a blank page. Pages also serves `tests/`, which is harmless.

## What it does

Shows the Overview diagram. A door (a waypoint that opens a diagram) has a quiet ↘ arrow in its bottom-right corner, named "Opens <diagram>": a click on the arrow goes through the door (Overview, Podcast, Transcription), and opens no card, selects nothing and drags nothing; a double-click on a door does nothing special (Jon, Dec 13). On any diagram but Overview, a ↖ arrow at the top left, before the breadcrumb, goes up a level ("Back up to <parent>"); the breadcrumb and Back go up too. This viewer draws no frame box, so the arrow heads the trail. Click the rest of a waypoint for its card. A tour stop's number sits at its box's top right. Every diagram in the map is loaded, not only those a door reaches: `server.mjs` lists the map folder at `GET api/diagrams` (on Pages, the contents API above), and with no list the viewer falls back to what doors reach.

The toolbar at the top right includes named controls with tooltips. The icons darken on hover or keyboard focus, and use full strength for increased contrast. On narrow screens the controls move to a second row. Each menu opens below its mark.

- **Diagrams** (lucide Boxes): every diagram as a tree, each under the diagram whose door opens it, indented, the one shown checked. A diagram no door opens (Screencast) sits under Overview, and its breadcrumb starts from Overview. A pick goes there through the URL, so Back comes back.
- **Tours** (Route): every tour, under its diagram's name. A pick starts that tour, which steps across diagrams. While it is read, **←** and **→** (named Prev and Next, each with its neighbour stop's title as a tooltip) sit in the toolbar right of Tours, always in the same place, and step it; the card shows the count, "2 of 16" (said "Stop 2 of 16"); the arrow keys step too, and flash the arrow they stand for, as a click would (a disabled one, at either end, doesn't flash). View-only, the top bar's line says so while a tour runs: "View only: <repo> · <map>. The arrow keys step through the tour, or click the arrows at the top right." A waypoint's card, tour or not, sits as close to its waypoint as it can while covering as little of the diagram as it can, in no particular corner, and never over the waypoint itself; on a tour, what isn't on the tour counts for little. A link's card, and any card in a window too narrow to dock beside the map, takes the corner that covers the least.
- **+**, **−** and **Fit** (Maximize): zoom in and out about the middle of the view, and frame the whole diagram. **Each diagram keeps its view:** the pan and zoom you leave a diagram at (a drag of the background, the wheel, a pinch, +, −, Fit) are kept in this browser's local storage, one per map folder and diagram, half a second after they stop, and come back when the diagram is shown again (on load, a reload, a door, a crumb, the menu, Back). A diagram with nothing kept is fitted, and a fit the viewer makes on its own isn't kept, so it still fits whatever window it is shown in. Starting a tour fits its diagram, and so does each diagram a tour goes to; a view you make during a tour is kept. Storage that refuses (private mode) means every diagram is fitted, as before.
- **Commit** opens **Review map changes**. The button lights up after a successful save and dims when Git reports a clean map. The viewer checks the current map’s diagram files every two seconds. When Git status is unavailable, you can still open the review.

  The review requests `GET api/commit-review` from the local server. It compares saved diagrams with the last Git commit, so dragging the same waypoint several times counts as one move. Changes made outside the viewer also appear. The map files hold your work. The local journal records editing activity and can combine repeated edits.

  Choose **Keep editing** to return to the map. At a natural stopping point, choose **Ask the agent to commit**. Bram prepares “Commit my map” with the map folder in its message box. Review the request and press Enter to send it. Neither opening the review nor preparing the request creates a commit.

  The handoff uses Bram’s doorway (`/__shell/doorway.js`, loaded by `index.html`) and the `commit-map` prompt declared in `.bram.json` with text in `docs/prompts/commit-map.md`. If the doorway is unavailable or refuses the request, a toast explains what to ask and the viewer copies the request where the browser allows. Each attempt logs one `[viewer] op=doorway` line.

The buttons are quiet (Jon, Dec 13: "dial down the size and emphasis"): 28 px high, a 13 px label at medium weight, no fill at rest and a light one under the pointer (`Quiet` in `app.declare`, in place of the library's Button); only Create in the New diagram and New tour forms keeps the accent. The top bar's hint wraps short of the toolbar, and the bar grows to fit it; in a window under 540 px wide the toolbar sits below the bar, however tall it has grown. Dragging a waypoint sends `POST api/move` (diagram, waypoint, x, y); a plain file server answers "Not saved", which is expected.

Editing (each edit changes the screen at once and sends one request to its own route; `server.mjs`'s header lists the routes, the records they make and the journal line each writes):

- **Words in place.** In the card, the title is a field: Return or leaving it saves, Escape takes it back, an empty title isn't saved. **Edit description** opens the Markdown in a field; **Done** (or leaving the field) saves it.
- **A type.** The card's type is a pop-up of the 15 types (Goal … Group, in `WAYPOINT_TYPES` order in `server.mjs`); a pick saves it at once and the box takes that type's colour. View-only, or on a tour, it is plain words. On a card too narrow for the type beside **Delete** and **Close** (a long type such as Code Component, in a window just wide enough to dock the card at the side), the type takes a line of its own and the two buttons go under it, at the right; the link card's Start and End wrap the same way.
- **A door.** On its home diagram, a waypoint's card has **Opens…** (or **Opens: <diagram>** when it is a door): a pop-up of **Nothing** and the diagrams it could open, in the tree's order. Left out are its home, the diagrams above its home (Overview among them), whose door here would make a cycle, and a diagram a door on another diagram already opens (a diagram sits under one diagram in the tree). A pick is one `set-door`: the box becomes a door at once (its ↘ arrow goes through it), the diagram moves under this one in the Diagrams tree and the trail, and the waypoint's appearance on that diagram, if it had one, goes (it is the frame there). **Nothing** makes it a plain waypoint again. Elsewhere, view-only or on a tour, the card says **Opens <diagram>** in words.
- **A waypoint.** Double-click the empty diagram: a Feature named "New waypoint" appears there, its card open with the title ready to type over. Nothing is pushed aside. **Delete** on the card deletes it, with its links, appearances and tour stops.
- **A link.** With a waypoint's card open, a blue **+** grip shows on its right side (on a waypoint whose home is this diagram). Drag it onto another box; each end attaches on the side facing the other, and the new link's card opens with its label field ready to type in. Click anywhere on a link or its label to show the reattachment handles. An empty label has no bubble. The link’s **card** takes the waypoint card's place, with the two ends it joins, its **label** (Return or leaving the field saves it; empty takes the label off), the symbol at its **start** and **end** (pop-ups of None, Arrow, Diamond, Circle, Socket (runs on) and Bar (does not depend on)), its **line** (Solid, Dashed, Dotted) and **Delete** (or the Delete key). Each change is one `set-link`; a choice the link already has sends nothing. Escape, **Close**, a press on the diagram or a waypoint's card closes it. View-only, the card shows the label and nothing to change.
- **On another diagram.** On its home diagram, a waypoint's card offers **Show on…**: a pop-up of the diagrams it isn't on yet (not its home, not the diagram it opens if it is a door, not one it already appears on). A pick (`add-appearance`) places it in the middle of that diagram's boxes (at the origin on an empty one), and a toast and the card's **Also on:** line say where. On a diagram it is shown on from elsewhere, its card offers **Remove from this diagram** (`remove-appearance`): the appearance goes, the waypoint stays at home with its links and tour stops and Undo puts it back. Neither is offered on a tour.
- **Writes made elsewhere.** While the tab is visible and the map editable, the viewer asks `api/ping` every 2 seconds when the map folder last changed (`changed`: the latest mtime of its diagram files, its journal, and the folder when a diagram file is made or removed, so a write through the server, a `git checkout` or a hand edit all move it, and the log doesn't). When it moves for a write the viewer didn't send, every file is read again (and any new diagram file) and put in place in one step: the diagram shown, the view, the open card (while its waypoint is still on the diagram), the tour's place and the undo list stay as they were; boxes whose records moved move. Each write's reply carries the map's `before` and `changed`, so the viewer's own writes don't make it read, unless another write came first. Nothing is read while a write is on its way, the card's description is open, or any text field (the card's title, the trail's name, a tour's name or description) is being typed in; it is when they're done. View-only, nothing polls.
- **A diagram.** **Diagrams → New diagram…** (at the menu's foot) opens a form by the button: a name and the door's type (Feature unless you pick another), then **Create** or Return. One write (`add-diagram`) makes the diagram's file and its door together: the door goes in the middle of the view of the diagram shown, labelled with the name, nothing pushed aside; the tree and the trail have the new diagram at once, and the viewer goes through the door (Back comes back to it). **Renaming:** the last crumb in the trail is a field; Return or leaving it saves (`rename-diagram`), Escape takes it back, an empty name isn't saved. A door keeps its own label when its diagram is renamed.
- **A tour.** **Tours → New tour…** opens a form by the button: a name, then **Create** or Return (`add-tour`). The tour belongs to the diagram shown, has no stops, and becomes the menu's pick. While a tour is picked, its stops are numbered on the diagram, and a waypoint's card has a tour part: the tour's **name** (Return or leaving it saves; empty isn't saved) and **description** (leaving it saves), and **Add to tour** (a waypoint shown here that isn't a stop; it goes at the end) or **Remove from tour**. Each is one `set-tour`. A tour stays picked while you put it together — a waypoint opened off it, the card closed — until you read it and end it, delete it, or press **Done with tour** in the top bar; reading a tour from the menu picks it too, and a stop removed while reading leaves its card open, off the tour. **Tours → Delete tour** deletes the tour picked (`delete-tour`), undoably.
- **What went wrong, in the log.** Where the map can be saved, the viewer tells `server.mjs`'s log (`<map folder>/.server.log`, below) a few things a diagnosis needs: one line when it starts (the map, the engine's version, the window), a write that failed (its route and why; a reply of 200 with `ok: false` counts, and the top bar says **Not saved**), the page's uncaught errors and unhandled rejections (at most 20 a page load), and each re-read of the map for a change made elsewhere. Each kind has its own budget a page load; a line that can't be sent is dropped, never reported. View-only (Pages), nothing is sent.
- **Undo.** Deletes only (a waypoint, a link, a tour, a waypoint removed from a diagram it was shown on): the last 20 in this browser tab, with ⌘Z (not while typing), the toast's **Undo**, or **Undo delete** in the top bar. The list is kept in the tab's session storage, so a reload doesn't lose it. Edits and moves are not undoable.

`app.declare` has the flow and steps toolkit pasted in at the top (source and commit in its header comment), because `include` resolves against the engine's site when the engine is cross-origin.

## Log vocabulary

`server.mjs` keeps a log beside the map, `<map folder>/.server.log`, git-ignored (it adds `.server.log*` to the folder's `.gitignore`). It is shaped after Bram's trace log (`docs/trace-vocabulary.md` in judell/bram): one line per event,

    <ISO time> [<category>] op=<name> key=value …

with a value quoted (as JSON) only when it holds a space, a quote or `=`, and a list joined with commas. **Grep the bracketed form**, `grep '\[refuse\]' maps/architecture/.server.log`, not the bare word: a viewer line can carry any words (an error's message), so `grep refuse` also finds lines that only mention it. The log is kept to about 1 MB: past that it becomes `.server.log.1` (one old copy) and the new log opens with `[server] op=log-rotated`. The ping the viewer asks every 2 seconds is not logged unless it fails, and nothing is logged per frame or per poll.

| Category and op | Emitter | Fields | Used for |
| --- | --- | --- | --- |
| `[server] op=start` | `server.mjs`, the `listen` callback | `port`, `map` (folder name), `dir`, `pid`, `node` | Which server wrote what follows, and on which folder. Two starts with no lines between them: it was restarted. |
| `[server] op=folder-made`, `op=dmap-made` | `server.mjs`, start-up | `dir`; `file` | The `--map` folder wasn't there (a typo in a path makes an empty map), or had no `d-map.json` and got an empty Overview. |
| `[server] op=gitignore` | `server.mjs` `log()` (via `ignoreOwnFiles`) | `added` (the lines appended) | The folder's `.gitignore` was made or lacked the journal's or the log's line. |
| `[server] op=log-rotated` | `server.mjs` `log()` | `bytes` (the old log's size), `kept` | The first line of a log that turned over: earlier lines are in `.server.log.1`. |
| `[route] op=request phase=entry` | `server.mjs`, the request handler | `id`, `method`, `path` | A request under `/declare/api/` arrived. **An entry with no exit of the same `id`** is a request the server died or hung in. |
| `[route] op=request phase=exit` | `server.mjs`, the response's `close` | `id`, `status`, `ms`, `aborted` (the client went first) | How each request ended and how long it took. A ping or an `api/log` gets its entry and exit only when it fails. |
| `[write] op=<route>` | `server.mjs` `apply()` | `id` (the request's), `ids` (the journal line's record id and diagram id), `files` (those written, or `none`), `removed` (a delete's count of records) | What a write changed, by ids and files, never words or bodies. A `[write]` with `files=none` changed nothing on disk. |
| `[refuse] op=<route>` | `server.mjs`, the response's `close` | `id`, `status`, `error` (the reason the answer gave), `ids` (those the body named) | Every 4xx and 5xx under `/declare/api/`, an unknown route included: what was refused and why. |
| `[viewer] op=boot` | `app.declare`, the App's `logger.started()` | `map`, `editable`, `engine` (the runtime's version), `renderer`, `window` (w×h), `diagram` | A page opened editable: which engine and window the lines after it come from. |
| `[viewer] op=write-failed` | `app.declare`, `save`'s `refused()` (`Writer`'s `onLoad` / `onError`) | `route`, `why` (`rejected 400: …`, `serverError 500`, `networkError`, `ok: false: …`) | A write the viewer sent that didn't land, as the viewer saw it; pairs with the server's `[refuse]` (absent for a network failure). At most 40 a page load. |
| `[viewer] op=doorway` | `app.declare` `doorwayDone()` (the toolbar's Commit) | `prompt` (`commit-map`), `outcome` (`staged`; `missing`: no doorway on this page; `rejected:<reason>`: Bram refused, e.g. `unreachable`, `unknown-prompt`) | Whether Commit reached Bram's window, and if not why. |
| `[viewer] op=uncaught`, `op=rejection` | `app.declare`, `watchErrors` (script) → `logger.pageError` | `message`, `where` (file:line:col, or the stack's first frame) | The page's uncaught errors and unhandled rejections. At most 20 a page load. |
| `[reload] op=done` | `app.declare` `reloaded()` → `reloadLine` | `reason` (`changed`: the ping's `changed` moved; `before-write`: another write came before one of this tab's; `retry`: the last re-read was dropped or failed), `ms`, `files`, `added` (diagrams new since) | One line per re-read of the map for a change made elsewhere. A run of them with nobody else editing: something keeps moving `changed`. At most 200 a page load. |
| `[reload] op=dropped` | `app.declare` `reloaded()` | `reason`, `ms`, `files`, `by` (`hold`: a field was being typed in; `write`: one of this tab's writes went out meanwhile) | A re-read thrown away, to be done again (`reason=retry` next). |
| `[reload] op=failed` | `app.declare`, `reload`'s `failed()` | `reason`, `ms` | A file of the map couldn't be read; nothing changed on screen, and it is tried again. |

The viewer's lines come through `POST /declare/api/log { category, op, fields }` (category `viewer` or `reload`, op a short lowercase name, at most 20 fields, each cut to 2 KB), only where the map can be saved; view-only (Pages), nothing is sent. A line that can't be sent is dropped and never reported, so logging can't loop.

## Tests

Run the viewer checks with the Declare checkout’s `verify` (`~/declarelang`, after `npm run build`). Each script also describes its setup.

The scripts run on `maps/fixture/`, not the default map: `verify` opens the page with no query string, so each script starts by loading it again with `?map=fixture` (`tests/fixture.mjs`). `maps/fixture/` is frozen test data, a copy of Bram Studio's map (whose real home is judell/bram-studio); don't edit it, and the scripts leave its files as they were. `routes.mjs` works on a scratch copy of it. The second half of `readonly` reads `?repo=judell/cognitive-tours&map=fixture` from GitHub, so it passes only once `maps/fixture/` is pushed to `main`.

    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/menus.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/write.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/edit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/readonly.mjs   # needs the network
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/live.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/diagrams.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour-edit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/links.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/appear.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/fit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/log.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/door.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/view.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/commit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/commit-state.mjs --fixtures ~/cognitive-tours/declare/tests/stub

`write`, `edit`, `diagrams`, `tour-edit`, `links`, `appear`, `fit`, `log`, `door`, `view` and `commit` send their requests to stubs (`tests/stub/api/<route>`; `stub/api/ping` makes them the editor). `doors`, `tour`, `menus` and `readonly` run with no stubs, so the viewer is view-only there, and with no `api/diagrams` it loads what doors reach; `menus` then answers `api/diagrams` itself, from `maps/fixture/`, and loads the page again. `live` answers `api/ping`, `api/diagrams`, `retitle`, `api/log` and `d-map.json` itself (Chrome's Fetch domain), moving `changed` and editing the d-map it serves, to check that the viewer re-reads the map for a write it didn't make and not for its own, with one `[reload]` line each; `log` answers `api/ping`, `retitle`, `describe` and `api/log` itself, refusing writes to check what the viewer tells the log (view-only first, then editable), and raises page errors as the window's `error` and `unhandledrejection` events, since `verify` fails a run on a real one; `door` and `view` answer `api/diagrams` themselves, so Screencast is loaded; `commit` stubs Bram's doorway (`window.BramDoorway`) in the page, and doesn't test Bram; it waits on real time (`drive.waitReal`), since a `Time` with a period isn't moved by `drive.wait`. What `server.mjs` does with them is checked on its own, with no browser, against a scratch copy of the map (934 checks: the diagram list, the file format byte for byte, sorted records, the delete cascade, that every edit undone leaves the files as they were, a diagram made with its door and renamed, a tour made, changed, deleted and restored, a link's label, end symbols and line set and taken off again, a waypoint shown on another diagram, removed and restored, a door set and cleared, every refusal changing nothing, the map served from a folder outside the repo, `changed`, a missing folder made with an empty Overview, and the log, line by line, in the form the Log vocabulary gives):

    node ~/cognitive-tours/declare/tests/routes.mjs

`card-link-viewer.mjs` checks the link reader in both editable and view-only modes. Start the server with `node server.mjs --source` for this test because it uses the Declare inspector. Set `VIEWER_URL` if needed. The default is `http://127.0.0.1:8300/declare/`.

    cd ~/cognitive-tours && npm i --no-save --package-lock=false playwright axe-core && npx playwright install chromium
    node declare/tests/card-link-viewer.mjs

`verify` mounts a program outside its own tree at `/__app__/`, where `../maps/<map>/` finds nothing (404, the tests then fail on null data). Until it can serve a parent folder, link the repo into its tree and run the program through the link, from `~/declarelang`:

    ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo
    node tools/verify.mjs my-apps/ct-repo/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    rm ~/declarelang/my-apps/ct-repo
