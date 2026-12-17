# Cognitive Tours

**Maps and guided tours of your code that you write yourself, linking why to how.**

> **A separate implementation.** This repo began as a fork of
> [Cognitive Tours](https://github.com/margaretstorey/cognitive-tours) by
> Margaret-Anne Storey and went its own way in December 2026. It may never
> merge back. Its direction: git as the shared store for maps, a static
> viewer on GitHub Pages, and the fewest moving parts
> ([#1](https://github.com/judell/cognitive-tours/issues/1),
> [#2](https://github.com/judell/cognitive-tours/issues/2),
> [#3](https://github.com/judell/cognitive-tours/issues/3)). The idea and the
> research below are hers.

**[See an example](https://judell.github.io/cognitive-tours/)** · [The research](#the-research)

## Why

- **Code outruns understanding.** With AI writing more of it, teams ship code nobody fully understands, and lose track of *why* it is the way it is (cognitive debt and intent debt).
- **Writing the tour is how you get it back.** You place waypoints (goals, needs, decisions, code, tests, risks, open questions), connect them, and write guided tours that walk from why to how. Tours you write yourself rebuild your own understanding; tours you share pass some of it on.
- **AI is a scaffold, not a substitute.** AI can help you capture what you know, but the understanding stays yours.

**Status:** an experimental line of work, maintained by Jon Udell with AI assistance (Claude Code). The original research prototype, and its live demo, are [upstream](https://github.com/margaretstorey/cognitive-tours).

## Try it, no install

- **[Bram Studio](https://judell.github.io/cognitive-tours/?repo=judell/bram-studio&map=studio):** a view-only map of a real project, an audio and video editor. The map lives in that project's own repo, and the viewer reads it from there. Pick **"The transcription pipeline"** from the Tours menu and step through it.
- **[This project](https://judell.github.io/cognitive-tours/):** the map of Cognitive Tours itself, from `maps/architecture/` here.
- **Any map in a public repo:** `https://judell.github.io/cognitive-tours/?repo=<owner>/<name>&map=<folder>` (optional `&branch=`). The viewer reads `maps/<folder>/` from that repo when the page opens.

**Prefer larger text or keyboard navigation?** Open [the architecture map in
Text view](https://judell.github.io/cognitive-tours/?map=architecture&view=text)
or choose **Text view** at the top of any map. Choose a text size, explore
connections as a list, or step through a tour. To share a stop in Text view,
include `view=text` in the query before the `#` fragment.

## The research

- [From Technical Debt to Cognitive and Intent Debt](https://queue.acm.org/doi/10.1145/3807966) (Storey, ACM Queue, 2026), the research foundation.
- [*Cognitive Tours: Making Understanding a Deliverable in AI-Assisted Development*](https://arxiv.org/abs/2611.08456) (arXiv, 2026), a longer version of the ICSE 2027 demo paper, which is under review.
- [An early demo video](https://www.youtube.com/watch?v=I2S5Ee3bzi8) (4 min, Oct 23, 2026); newer walkthroughs coming soon.
- **Earlier work, 20 years ago:** [*Shared waypoints and social tagging to support collaboration in software development*](https://doi.org/10.1145/1180875.1180906) (Storey, Cheng, Bull and Rigby, CSCW 2006), which introduced waypoints in TagSEA, and [*Presentations by programmers for programmers*](https://doi.org/10.1109/ICSE.2007.67) (Cheng, Desmond and Storey, ICSE 2007), which introduced tours of code.

---

## What it does

Cognitive Tours lets you place waypoints on an interactive graph. Each
waypoint is a meaningful place in your project: a user need, a design
decision, a risk, a key component, a test, or an open question. You then
connect waypoints into guided tours that tell the story of your codebase.

A map is a tree of **diagrams**: a waypoint can be a door that opens the
diagram below it, a breadcrumb and a back arrow lead up, and a waypoint can
appear on more than one diagram. Click a waypoint and its **card** opens
beside it. The card is the editor: type, title, a Markdown description,
which diagram it opens. Links carry a label, end symbols and a line style.

A **tour** is an ordered path through waypoints, across diagrams if need
be. Pick one from the Tours menu; Prev and Next in the toolbar step through
it, and the card says which stop you are on. Stops are added and removed
from the card.

Come back to the tab after a `git pull` and the map **reloads by itself**.
Deleting a waypoint, a link or a tour can be **undone** (Undo, or Ctrl/⌘-Z).
On GitHub Pages the viewer is read-only.

See [Story Shapes](docs/patterns/README.md) for our growing pattern library of spatial storytelling shapes (starting with [Forked Comparison](docs/patterns/forked-comparison.md)) and the prior art behind them.

---

## Ontology (in progress!)

Waypoints are typed - and for now hardcoded.  Edges are not typed.
Waypoints can be of type: Goal, User need, feature, ADR, risk, open question, code components
Tours link waypoints according to a goal (name of the tour)

---

## Skills for Claude Code

The Claude Code skills (starting map, suggest, audit) live in the upstream repo, [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours); this repo has its own `commit-map` skill in `skills/`.

---

## Running locally

```bash
git clone https://github.com/judell/cognitive-tours
cd cognitive-tours
node server.mjs
```

Open http://127.0.0.1:8300/declare/. That's this project's own map, from
`maps/architecture/`. `--map <folder>` edits another map: a new folder starts
an empty one, and the folder can be in another repo
(`--map ../myproject/maps/myproject`). `--port 8301` runs a second server.
There is nothing to install except Node.

**The map is files in the repo; there is no database**
([ADR 010](docs/adr/010-map-as-json-files.md)). Every edit is written to
`maps/<name>/` at once, one file per diagram and one line per waypoint,
link or tour. To share your work, commit and push; to pick up someone
else's, pull and reload.

**A map lives in the repo it maps**
([ADR 011](docs/adr/011-map-in-home-repo.md)). The Bram Studio map is in
`judell/bram-studio`, beside the code it explains, and it's committed
there. `maps/fixture/` here is a frozen copy of it that the tests use.

**A note on Bram.** This repo is maintained using [Bram](https://github.com/judell/bram), a workspace that routes AI-agent changes through an approval Worklist. If you don't use Bram, ignore the Bram parts: the "driven through Bram" section of `AGENTS.md` and the `bram:start`/`bram:end` import at the end of `CLAUDE.md`. Nothing in the viewer or the server depends on Bram. If your AI agent starts proposing "worklist items", tell it Bram isn't in use here, or delete those lines from your copy. To use Bram yourself, install it and run its Setup on your clone.

---

## Faster first launch

GitHub Pages compiles the viewer before publishing it. Visitors download the
runtime and the compiled app together. Map data still loads from the requested
repository, so changing a tour or moving a waypoint needs no rebuild.

For the same startup locally, run this once from the project root. If you
already have a working Declare checkout next to this repo, just run the last
command. Set `DECLARE_HOME` for a checkout elsewhere.

```sh
git clone https://github.com/davidtemkin/declarelang ../declarelang
git -C ../declarelang checkout 53efe7398e1794be06e03a860a49bac05d1da982
npm ci --prefix ../declarelang --ignore-scripts
node declare/build.mjs
```

Reload the usual local URL. The server checks the source hash on every page
load. With a missing or outdated build it loads Declare from the web and
compiles in the browser. Run `node declare/build.mjs` again after changing
`app.declare` or updating Declare. Keep the revision here and in
`.github/workflows/pages.yml` in sync. The generated `declare/dist/` is ignored.
Use `node server.mjs --source` for inspector-based tests such as
`declare/tests/card-link-viewer.mjs`.

To compare startup times with local assets, install Playwright and Chromium
(`npm install --no-save --package-lock=false playwright axe-core`, then
`npx playwright install chromium`). Run `node declare/tests/startup.mjs` after
building. It opens the same linked stop in fresh browser contexts, times when
Next is available, and checks navigation and edit availability. The Pages
test simulates GitHub responses, so it excludes Internet latency. Pass
`--smoke` for one compiled launch in each setting, or add `--webkit` after
installing WebKit with Playwright. Pages also runs the compiled reader and
editor accessibility tests before deployment.

## Architecture

- **Viewer:** `declare/`, one page written in [Declare](https://davidtemkin.github.io/declarelang/) (`app.declare`). It reads a map, and edits it where a server answers.
- **Server:** `server.mjs`, dependency-free Node. It serves the repo and writes the viewer's edits to `maps/<name>/`, keeping the file format byte for byte.
- **Pages:** serves `declare/dist/`. The viewer reads a map from a repo with `?repo=&map=`.
- **Persistence:** JSON files in `maps/<name>/`, in git.
- **Tests:** the Declare checkout's `verify` for the viewer, and `node declare/tests/routes.mjs` for the server. See `declare/README.md`.

See `CLAUDE.md` for the full project state, key decisions, and backlog.

---

## Contributing

**If you are a new collaborator, start here:** read issues #1–#3 for where
this implementation is going, and walk the Bram Studio tour above to see
what a map looks like.

Read `CLAUDE.md` before touching any code. It is the cognitive layer — the 
bridge between intent, understanding, and code.

This project uses a two-Claude workflow: one Claude instance handles 
planning and architecture (working from CLAUDE.md), another handles 
implementation via Claude Code. If you are contributing as a developer, 
start Claude Code from the repo root and it will read CLAUDE.md 
automatically.

**Note for collaborators:** the map is in git, so `git diff maps/` shows
every edit and `git checkout maps/` undoes it. In the viewer, deleting a
waypoint, a link or a tour can be undone; nothing else can.

## License

MIT. See [LICENSE](LICENSE).
