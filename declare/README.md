# Declare viewer (experimental)

A static viewer for the map in `maps/studio/`, written in [Declare](https://davidtemkin.github.io/declarelang/). One page (`index.html`) imports the engine from a URL and boots `app.declare`. Served by `server.mjs` it is also an editor; any other file server gives a view-only map. The React app remains the full editor for now.

## Run it

Bram runs it as this project's app (`.bram.json`'s `server` block): it starts with Bram, and the top bar's **app** button opens it. Run one server at a time, since two would write the same files. Without Bram, from the repo root:

    node server.mjs --map maps/studio        # --port 8301 if 8300 is busy

then open <http://127.0.0.1:8300/declare/>. The map is read in place from `../maps/studio/` (the `base` attribute on the App in `app.declare`), so serve the repo root, not `declare/`. Edits land in the real `maps/studio/` and are journalled in its git-ignored `.journal.jsonl`; the `commit-map` skill turns them into commits. Any plain file server (`python3 -m http.server 8300`) shows the map without saving.

## On GitHub Pages

Pages publishes this folder as it is (`.github/workflows/pages.yml`, only when `declare/` changes). There, and on any server that doesn't answer `GET api/ping`, the viewer is view-only: the card shows the words with nothing to edit them, nothing drags, and double-click adds nothing. A map is read from its home repo through raw.githubusercontent.com when the page opens:

    https://judell.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>[&branch=<b>]#<diagram id>

`branch` defaults to `main`. With no `?repo=`, Pages shows this repo's `studio` map. Which diagrams the map has comes from GitHub's contents API (`api.github.com/repos/<owner>/<name>/contents/maps/<folder>?ref=<branch>`), one unauthenticated request per page load, within GitHub's 60 an hour per visitor; if it fails, the viewer loads only the diagrams doors reach. A push to the map's repo shows within raw.githubusercontent.com's caching (a few minutes), with no build. A repo or map that isn't there shows a "Couldn't read map…" line instead of a blank page. Pages also serves `tests/`, which is harmless.

## What it does

Shows the Overview diagram; double-click a door to open its diagram (Overview, Podcast, Transcription), the breadcrumb and Back go up; click a waypoint for its card. Every diagram in the map is loaded, not only those a door reaches: `server.mjs` lists the map folder at `GET api/diagrams` (on Pages, the contents API above), and with no list the viewer falls back to what doors reach.

The stack at the bottom left, view-only as well as editable:

- **Diagrams**: every diagram as a tree, each under the diagram whose door opens it, indented, the one shown checked. A diagram no door opens (Screencast) sits under Overview, and its breadcrumb starts from Overview. A pick goes there through the URL, so Back comes back.
- **Tours**: every tour, under its diagram's name. A pick starts that tour, which steps across diagrams.
- **+**, **−** and **Fit**: zoom in and out about the middle of the view, and frame the whole diagram. Dragging a waypoint sends `POST api/move` (diagram, waypoint, x, y); a plain file server answers "Not saved", which is expected.

Editing (each edit changes the screen at once and sends one request to its own route; `server.mjs`'s header lists the routes, the records they make and the journal line each writes):

- **Words in place.** In the card, the title is a field: Return or leaving it saves, Escape takes it back, an empty title isn't saved. **Edit description** opens the Markdown in a field; **Done** (or leaving the field) saves it.
- **A type.** The card's type is a pop-up of the 15 types (Goal … Group, `app/lib/types.ts`'s order); a pick saves it at once and the box takes that type's colour. View-only, or on a tour, it is plain words.
- **A waypoint.** Double-click the empty diagram: a Feature named "New waypoint" appears there, its card open with the title ready to type over. Nothing is pushed aside. **Delete** on the card deletes it, with its links, appearances and tour stops.
- **A link.** With a waypoint's card open, a blue **+** grip shows on its right side (on a waypoint whose home is this diagram). Drag it onto another box; each end attaches on the side facing the other. Click anywhere on a link or its label to show the reattachment handles. An empty label has no bubble. To delete the selected link, press **Delete link**, or Delete.
- **Undo.** Deletes only, as in the React app: the last 20 in this browser tab, with ⌘Z (not while typing), the toast's **Undo**, or **Undo delete** in the top bar. The list is kept in the tab's session storage, so a reload doesn't lose it. Edits and moves are not undoable.

`app.declare` has the flow and steps toolkit pasted in at the top (source and commit in its header comment), because `include` resolves against the engine's site when the engine is cross-origin.

## Tests

527 checks in six scripts (14 doors, 324 tour, 34 menus, 18 write, 94 edit, 43 readonly), run with the Declare checkout's `verify` (`~/declarelang`, with `npm run build` done). The exact command is in each script's header:

    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/menus.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/write.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/edit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/readonly.mjs   # needs the network

`write` and `edit` send their requests to stubs (`tests/stub/api/<route>`; `stub/api/ping` makes them the editor). `doors`, `tour`, `menus` and `readonly` run with no stubs, so the viewer is view-only there, and with no `api/diagrams` it loads what doors reach; `menus` then answers `api/diagrams` itself, from `maps/studio/`, and loads the page again. What `server.mjs` does with them is checked on its own, with no browser, against a scratch copy of the map (339 checks: the diagram list, the file format byte for byte, sorted records, the delete cascade, and that every edit undone leaves the files as they were):

    node ~/cognitive-tours/declare/tests/routes.mjs

`verify` mounts a program outside its own tree at `/__app__/`, where `../maps/studio/` finds nothing (404, the tests then fail on null data). Until it can serve a parent folder, link the repo into its tree and run the program through the link, from `~/declarelang`:

    ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo
    node tools/verify.mjs my-apps/ct-repo/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    rm ~/declarelang/my-apps/ct-repo
