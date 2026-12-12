# Cognitive Tours

**Maps and guided tours of your code that you write yourself, linking why to how.**

**[Try the demo](https://cognitive-tours-demo.vercel.app)** · [The research](#the-research)

[![A tour in Cognitive Tours: the map of waypoints on the left, the current stop and the bridge to the next one in Tour Controls on the right](docs/images/graph-view.png)](https://cognitive-tours-demo.vercel.app)

## Why

- **Code outruns understanding.** With AI writing more of it, teams ship code nobody fully understands, and lose track of *why* it is the way it is (cognitive debt and intent debt).
- **Writing the tour is how you get it back.** You place waypoints (goals, needs, decisions, code, tests, risks, open questions), connect them, and write guided tours that walk from why to how. Tours you write yourself rebuild your own understanding; tours you share pass some of it on.
- **AI is a scaffold, not a substitute.** AI can help you capture what you know, but the understanding stays yours.

**Status:** a research prototype, built by its author with AI assistance (Claude Code), and used on itself: the map and tours describe how it was built. Feedback and ideas are welcome.

## Try it in two minutes, no install

- **[The demo](https://cognitive-tours-demo.vercel.app):** a real map, of Cognitive Tours itself. Click **Intro** for a one-minute walkthrough, then pick **"A Research Story Behind Cognitive Tours"** and step through it. Anyone can edit it; it resets every hour.
- **A sandbox of your own** to write waypoints and tours: ask the author for one.

More in **[Getting started](docs/GETTING-STARTED.md)**, including a map of Flask, a codebase the author didn't write.

## The research

- [From Technical Debt to Cognitive and Intent Debt](https://queue.acm.org/doi/10.1145/3807966) (Storey, ACM Queue, 2026), the research foundation.
- [*Cognitive Tours: Making Understanding a Deliverable in AI-Assisted Development*](https://arxiv.org/abs/2611.08456) (arXiv, 2026), a longer version of the ICSE 2027 demo paper, which is under review.
- [An early demo video](https://www.youtube.com/watch?v=I2S5Ee3bzi8) (4 min, Oct 23, 2026); newer walkthroughs coming soon.
- **Earlier work, 20 years ago:** [*Shared waypoints and social tagging to support collaboration in software development*](https://doi.org/10.1145/1180875.1180906) (Storey, Cheng, Bull and Rigby, CSCW 2006), which introduced waypoints in TagSEA, and [*Presentations by programmers for programmers*](https://doi.org/10.1109/ICSE.2007.67) (Cheng, Desmond and Storey, ICSE 2007), which introduced tours of code ([PDF](docs/papers/tours-2006.pdf)).

---

## What it does

Cognitive Tours lets you place waypoints on an interactive graph — each 
waypoint is a meaningful place in your project: a user need, a design 
decision, a risk, a key component, a test, or an open question. You then 
connect waypoints into guided tours that tell the story of your codebase.

The app is self-documenting: the waypoints and tours in the live app 
describe Cognitive Tours itself.

Tours support **docent mode** — per-step narrative written by the tour author 
that guides the reader between waypoints, like a museum audio guide. Tours can 
also be toggled to a **markdown view** and exported as dated snapshots to the 
`tours/` folder. The graph panel has a **search/filter bar** to find nodes 
quickly as the map grows.

New waypoints, whether a skill added them, a teammate did, or you just made 
one, wear a **red halo** until you click into their description, so nothing 
slips in unnoticed; the filter panel's **New to you only** shows just those. 
Come back to the tab after running a skill and the map **reloads by itself**, 
so what it added appears, with its halo. 
When something new lands on top of others, the map **makes room** by nudging 
only the waypoints in the way, so the layout you know stays put. Deleting a 
waypoint or a link can be **undone** (Undo, or Ctrl/⌘-Z).

---

## Ontology (in progress!)

Waypoints are typed - and for now hardcoded.  Edges are not typed.
Waypoints can be of type: Goal, User need, feature, ADR, risk, open question, code components
Tours link waypoints according to a goal (name of the tour)

---

## Skills for Claude Code

The Claude Code skills (starting map, suggest, audit) live in the upstream repo, [margaretstorey/cognitive-tours](https://github.com/margaretstorey/cognitive-tours); this fork doesn't ship them.

---

## Running your own instance
See [SETUP.md](./SETUP.md) for instructions on cloning this to run against your own database and project.

## Running locally

```bash
git clone https://github.com/margaretstorey/cognitive-tours
cd cognitive-tours
npm install
npx prisma generate
npx prisma migrate dev
npm run dev
```

Open http://localhost:3000.

### Environment variables

To connect to the shared Turso database, 
create a `.env.local` file:

TURSO_DATABASE_URL=your-turso-url

TURSO_AUTH_TOKEN=your-turso-token

Contact Margaret-Anne for the credentials.

**Note:** The shared database has no conflict protection. If two people 
edit simultaneously, changes can overwrite each other silently. Coordinate 
with Margaret-Anne before making significant changes, and back up `/api/data` 
first. Alternatively, create your own Turso database at turso.tech for 
isolated local development.

The app uses SQLite locally via Prisma. The production deployment uses 
Turso (hosted SQLite) on Vercel.

---

## Architecture

- **Next.js 16 + TypeScript + Tailwind + React Flow**
- **Three-panel layout:** graph (left), waypoint detail (right), tour bar (top)
- **Persistence:** SQLite + Prisma locally, Turso in production
- **State:** single root component `CognitiveToursApp.tsx` owns all app state

See `CLAUDE.md` for the full project state, key decisions, and backlog.

---

## Contributing

**If you are a new collaborator, start here:** open the demo and follow 
the tours before reading any code. "A Research Story Behind Cognitive Tours" 
explains the research motivation, and "Architecture of the Cognitive Tours 
App Code" walks through the code. The app is self-documenting: the tours are 
the onboarding.

Read `CLAUDE.md` before touching any code. It is the cognitive layer — the 
bridge between intent, understanding, and code.

This project uses a two-Claude workflow: one Claude instance handles 
planning and architecture (working from CLAUDE.md), another handles 
implementation via Claude Code. If you are contributing as a developer, 
start Claude Code from the repo root and it will read CLAUDE.md 
automatically.

**Note for collaborators:** Before making significant changes, visit 
/api/data and save the JSON as a backup. Deleting a waypoint or a link can 
be undone; nothing else can.

The constitution (8 principles) lives at `.specify/memory/constitution.md`. 
Read it before adding any feature.

## License

MIT. See [LICENSE](LICENSE).
