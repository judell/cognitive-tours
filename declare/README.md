# Declare viewer (experimental)

A static viewer for the map in `maps/studio/`, written in [Declare](https://davidtemkin.github.io/declarelang/). One page (`index.html`) imports the engine from a URL and boots `app.declare`; any file server will do. The React app remains the editor for now.

## Run it

From the repo root:

    python3 -m http.server 8300

then open <http://127.0.0.1:8300/declare/>. The map is read in place from `../maps/studio/` (the `base` attribute on the App in `app.declare`), so serve the repo root, not `declare/`.

## What it does

Shows the Overview diagram; double-click a door to open its diagram (Overview, Podcast, Transcription), the breadcrumb and Back go up; click a waypoint for its card; the "Tour:" button steps through the first tour, across diagrams. Dragging a waypoint sends `POST api/move` (diagram, waypoint, x, y); a plain file server answers "Not saved", which is expected. `edit-journal`'s `server.mjs` answers it.

`app.declare` has the flow and steps toolkit pasted in at the top (source and commit in its header comment), because `include` resolves against the engine's site when the engine is cross-origin.

## Tests

356 checks in three scripts (14 doors, 324 tour, 18 write), run with the Declare checkout's `verify` (`~/declarelang`, with `npm run build` done). The exact command is in each script's header:

    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour.mjs
    node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/write.mjs --fixtures ~/cognitive-tours/declare/tests/stub

`verify` mounts a program outside its own tree at `/__app__/`, where `../maps/studio/` finds nothing (404, the tests then fail on null data). Until it can serve a parent folder, link the repo into its tree and run the program through the link, from `~/declarelang`:

    ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo
    node tools/verify.mjs my-apps/ct-repo/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
    rm ~/declarelang/my-apps/ct-repo
