# Pattern: Work in Flight

*Where each change is right now, when one piece of work is spread over several repos, branches and people.*

These are first notes, from one map. No tour has been made for it yet.

## Glance-read

What has landed, what is waiting, and on whom.

## When to use

Use **Work in Flight** when a fix is found in one project, made in another and offered to a third, and nobody can hold it all in their head.

**When not to use it:** for one repo with one branch, or to explain how something is built.

**It has a shelf life.** [Forked Comparison](forked-comparison.md) explains an architecture and stays true for as long as the architecture does. This shape describes a moment, and goes out of date as the work lands.

## Spatial grammar

1. **Rows, top to bottom, in the order work moves:** issues, pull requests, branches, worktrees, then repos.
2. **The apps that use the result sit near the bottom.** Reading up from an app shows which version it runs and why.
3. **The reasons sit to one side.** Decisions such as "fix on the fork first, then offer upstream" are in a block of their own, with no links. They apply to the whole map, not to one box.

## Element mix

| Type | Role in the shape |
|---|---|
| **Issue** | What was found, and which app found it. |
| **Pull Request** | What was offered, and what became of it. |
| **Branch** | Where the change is, and what else is on that branch. |
| **Worktree** | Which branch is checked out where. |
| **Repo** | Who owns the code, and who builds from it. |
| **Decision** | The working rules, off to one side. |
| **Open Question** | What nobody has settled yet. |

The first five types were added to the viewer for this map (Dec 18, 2026). Links are plain verbs: *fixed by*, *taken into*, *checked out*, *builds from*, *waits on*, *fork of*.

## Tour choreography & felt pacing

None yet. A natural first tour follows one fix from the app that found it, through the issue and the pull request, and back to the app that uses it.

## What got in the way

1. **Links crossing.** Four issues lead to one pull request, and their curves swung across each other. That was the viewer's fault, and is fixed (`942d1483`).
2. **A ring of linked boxes.** A box inside the ring can't link to one outside it without crossing a line. Moving boxes is the only cure.

## Still open

- Once the work lands, is the map updated, kept as a record, or deleted? A working answer (Dec 18): update it, and leave the change visible. **Cross out** what was true and has changed, with **Replace** when something took its place; delete what was a mistake. When crossed-out boxes get in the way, delete them: git keeps the history.
- Which parts are worth keeping up by hand, when git and GitHub already know them?

## Live examples

- **Declare workspace — issues, pull requests, branches, worktrees:** [live map](https://judell.github.io/cognitive-tours/?repo=judell/declarelang&branch=studio-fixes&map=workspace) · [source (`maps/workspace/d-map.json` in judell/declarelang)](https://github.com/judell/declarelang/blob/studio-fixes/maps/workspace/d-map.json)
  - The Declare engine, its fork, and the two apps built on it, Bram Studio and Cognitive Tours. It shows the work as it stood on Dec 18, 2026.
