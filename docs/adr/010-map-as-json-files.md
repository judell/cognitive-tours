# ADR 010: The Map Is JSON Files in the Repo

**Status:** Accepted on this repo, a separate implementation of Cognitive Tours (Dec 11 2026). Supersedes ADR 003 (Turso) and ADR 005 (SQLite + Prisma) here; upstream keeps them.  
**Date:** 2026-12-11  
**Related:** issues #1 (fewest moving parts), #2 (editing through the Contents API), #3 (the map as a file); worklist items `map-in-repo` (`6ba002a`), `json-store`, `remove-prisma`  
**Author:** Jon Udell (decision), Claude (write-up)  
**Note (Dec 13):** the React app that implemented this is gone (issue #4). `server.mjs` is now the store and `render()` in it defines the format. The decision stands; the paths below (`app/lib/...`, `map:dev`, `tests/fixtures/map/`) name the removed implementation, at 0ec24b6.  
**Amended by ADR 011 (Dec 13):** a map lives in the repo it maps. "Commit `maps/<name>/` to share it" holds, but in the map's home repo; Bram Studio's map moved to `judell/bram-studio`.  
**Note (Dec 18, `full-undo`):** `server.mjs` now keeps an undo history in SQLite, `<map folder>/.history.db`. The decision stands: the map is its JSON files, read and written directly, and nothing reads the map from the database. It holds only what past edits changed, is git-ignored and never published, and can be deleted at any time with the loss of the history alone. Node has SQLite built in, so there is still nothing to install.

---

## Context

Jon wanted someone else (Peggy) to pick up the Bram Studio map where he left
off, with GitHub as the shared persistence layer, and each subproject's map
kept apart. `map-in-repo` put the map in git as JSON, one folder per
subproject, with SQLite as a local cache loaded from it and dumped back. That
left a gap: an edit lived only in the cache until someone remembered to dump,
and loading would erase it. Jon: "that sounds pretty unacceptable", then,
looking at the guards proposed for it: "This is a pretty small amount of
data. What is SQLite even buying us here? Caching does not sound important."

It wasn't buying much. The map is tens of waypoints and links; the client
already loads it whole in one call (`GET /api/data`). The database's real
work was in the write routes: validation, a few cascades, tour stop order.

## Decision

**The app reads and writes `maps/<name>/` directly. There is no database.**

- **Format** (`app/lib/map-files.ts`): one file per diagram, named by diagram
  id; each record (waypoint, appearance, link, tour) in exactly one file,
  sorted by id, one per line. Diffs and merges work record by record.
- **Store** (`app/lib/map-store.ts`): `MAP_DIR` names the folder (`map:dev --
  <name>` sets `maps/<name>`; plain `npm run dev` uses `maps/local/`, a
  gitignored scratch map). Every request reads the whole folder, so a `git
  pull` or a hand edit shows on the next load. Every write goes through one
  queue per server (read, change, write back only the files that changed,
  each by temp file and rename).
- **The API is unchanged**: the same routes, bodies, responses and rules, so
  the client didn't change.
- **Tests** run against a committed fixture, `tests/fixtures/map/`, copied
  fresh into `tests/.map/` each time the test server starts.

## Consequences

**Positive**

- Every edit is in the working tree at once: `git status` is the honest
  answer to "what haven't I shared?", and commit and push is the whole
  hand-off. Pull is the whole pick-up.
- No cache to fall out of step, no load or dump step, no migrations.
- Each test run starts from the same map, not from whatever the last run left.

**Negative**

- **Two editors on one running server** are serialized, but two people on
  two machines meet in git: a conflict in `maps/` is resolved by hand, one
  line per record.
- **Reading the whole folder per request** is fine at this size; a map of
  thousands of records would want an in-memory copy invalidated on file
  change.
- **No referential integrity** beyond what the routes check, as before:
  the old schema had none either (links and stops of a deleted waypoint were
  always kept for undo).

## Alternatives considered

- **Keep SQLite as a cache, autosave it to JSON** (`map-autosave`, built and
  dropped, stashed): closes the gap, but keeps a load step, a fingerprint to
  detect unsaved work, and code whose only job is keeping two copies in step.
- **SQLite committed to git**: binary, no diffs, no merges.

## Next

`remove-prisma` deletes what this leaves unused (Prisma, the schema and
migrations, `db.ts`, the SQLite packages, upstream's cron routes). Issue #2's
browser editing through the Contents API is the step after.
