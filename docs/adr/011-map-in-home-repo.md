# ADR 011: A Map Lives in the Repo It Maps

**Status:** Accepted (Dec 13 2026). Amended Dec 18 2026: whoever edits a map commits it, with the viewer's Commit (marked below). Amends ADR 010: "commit `maps/<name>/` to share it" now means committing it in the map's home repo, which is this repo only for this repo's own map.
**Date:** 2026-12-13
**Related:** issues #1 (fewest moving parts), #2 (editing through the Contents API, dropped here); worklist items `pages-from-home-repo`, `viewer-parity`, `studio-map-to-home`
**Author:** Jon Udell (decision), Claude (write-up)

---

## Context

The first map, Bram Studio's, was kept in this repo at `maps/studio/` while the tool was built. But it explains Bram Studio's code, its decisions are Bram Studio's, and the people who would read it are Bram Studio's. Kept here, it drifts from the code it describes, and its commits land in the wrong history.

The Dec 11 and 12 plans had Pages build each map from this repo, and then let a browser edit a map through GitHub's Contents API (#2). Both left out the agent. Building a map is done with an agent beside you, and an agent can't see edits held in a browser, or commit them for you.

By Dec 13 Jon was already working this way: two Bram-managed repos open side by side, Cognitive Tours and Bram Studio, with the Bram instance in each "usefully collaborating".

## Decision

**A map lives in the repo of the thing it maps.** Cognitive Tours is the editor and viewer, not the map's home.

- **The home repo holds the map,** at `maps/<name>/`. Bram Studio's map is `judell/bram-studio`'s `maps/studio/`. This repo's own map, `maps/architecture/`, explains Cognitive Tours, so its home is here.
- **Building a map is local, in two Bram windows.**
  - **Cognitive Tours' Bram is the editor.** It runs `node server.mjs --map ../bram-studio/maps/studio`. `--map` is read relative to `server.mjs`'s folder, so repos side by side need no personal path. Edits land in the home repo's working tree, journalled.
  - **The home repo's Bram is the domain expert.** It reads the same files and checks the map against its code. It can stay minimized: the editor session reads its Bram directly (the port is in `<home>/.bram/.bram-port`; `/__search` answers there as it does here), which covers the history, issues and sessions a waypoint needs. That access is read-only.
  - **The home repo commits.** The editor session turns the journal and diff into batches (`commit-map`) and hands them to the home repo's session, which commits them through its own Worklist. That click stays in the home repo's pane. *(Amended Dec 18. Jon: "let's skip the worklist it is too much ceremony". The viewer's **Commit** now makes the commit in the home repo, on the branch checked out there. The home repo's session needn't be involved.)*
- **No auto-commit.** The journal and `commit-map` turn edits into commits you agree to. *(Still so after Dec 18: the dialog lists the changes, and nothing is committed until you click.)*
- **Pages is view-only, reading the home repo:** `judell.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>`. With no `?repo=` it shows this repo's `architecture` map. A push to the home repo is the publish, with no build.
- **No remote editing** (#2 is dropped): an agent can't see edits held in a browser.

## Consequences

**Positive**

- A map's commits sit beside the code they describe, in the history of the repo they explain.
- One Cognitive Tours checkout edits any map, and nothing is installed in the home repo: no copy of the skill, no prompt entry.
- Pages needs no build per map.

**Negative**

- **A commit takes two windows.** The click in the home repo's Worklist remains. A streamlined map commit that skips the Worklist was discussed and deferred. *(Built Dec 18, `commit-map-directly`: one window now.)*
- **The tests can't follow a live map.** The viewer tests need a map that doesn't change, so a frozen copy of the Studio map stays here as `maps/fixture/` (the viewer reads only under `maps/`, so it can't sit under `declare/tests/`). It is test data, and its README says where the real map is.
- **Two repos side by side** is the assumed layout for a relative `--map`. Anywhere else takes an absolute path.
