# Getting started with Cognitive Tours

Cognitive Tours is a map of a software project: **waypoints** for what
matters (goals, user needs, features, decisions, code, tests, risks, open
questions), linked to each other, and **tours** that walk a reader through
them in order, with a short narrative between stops. You build the map
yourself; writing it is how the understanding gets built. See the
[README](../README.md) for the ideas behind it.

## 1. Try it (nothing to install)

| Site | What it's for |
|---|---|
| [The demo](https://cognitive-tours-demo.vercel.app) | A copy of the author's own map of Cognitive Tours. Choose **"A Research Story Behind Cognitive Tours"** in the tour selector and step through it with **Next**. It's reset every hour, so edits don't last. |
| [The Flask example](https://cognitive-tours-demo-flask.vercel.app) | The same tool used on a codebase its author didn't write (a fork of Flask). |
| **A sandbox of your own** | A blank map for writing your own waypoints and tours: ask the author for one. |

**Things to try in a sandbox:**
- **Add Waypoint** (in the waypoint panel): give it a label, a type and, if it
  belongs to a file, the file's path in your repo.
- Drag from one waypoint to another to connect them, and name the link
  (for example "motivates" or "implemented by").
- **+ New Tour**: pick waypoints in order and write the narrative for each
  stop. Then step through it with **Next**, or switch to **Markdown View**.

**Point a sandbox at your code.** Both settings belong to your browser, so
each person sets their own:
- **"View on GitHub":** on a waypoint with a file path, choose **Set your
  team's GitHub repo** and paste the repo's URL.
- **"Open in VS Code":** enter **Your code folder**, the folder where the repo
  is checked out on this computer.

A file path can also be a full `https://` link (a doc, notes in another
repo); it's used as it is.

**Keep your work.** Anyone can edit a sandbox, and its map may be cleared.
Use **Download backup** (top right) to save a copy, and **Export tour** or
**Export full map** for a readable Markdown version.

## 2. Use it on your own project

- **Ask for a site.** Each team in the author's course gets its own site and
  database, with an empty map.
- **Or run your own copy:** see "Running locally" in the [README](../README.md#running-locally).

## 3. The AI skills (Claude Code)

The Claude Code skills live in the upstream repo, [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours); this fork doesn't ship them.

## Before you share a link

There's **no login**, and **undo only for deletes** (in that browser, until
you reload): anyone with a site's link can change its map. Download a backup before sharing it, and again after a working session.
