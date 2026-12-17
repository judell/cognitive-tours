# Story Shapes — A Pattern Library for Cognitive Tours

**Infinite stories, a much smaller set of story shapes.**

This library catalogs reusable spatial storytelling patterns for [Cognitive Tours](../../README.md) — grounded in real published maps and the failed layouts that led to them. Ongoing discussion and collaboration live in [#6](https://github.com/judell/cognitive-tours/issues/6).

## Why story shapes

- **A map is a cloud of linked concepts, not a forced sequence.** Waypoint types such as Persona, Goal, User Need, Feature, Risk, and Decision do not march in a single line. Spatial organization — proximity, alignment, visual mass, containment, axes — carries meaning before a reader opens a single card. Tours then layer an ordered walk on top without dictating the map's shape.
- **Curing the blank-slate problem.** Explaining a real project from scratch is hard. Because maps live in their own repositories and are viewed through one shared viewer (`?repo=<owner>/<name>&map=<folder>`), opt-in community examples can be indexed here by shape — first as documentation for humans and agents, and eventually as a catalog the editor itself can consult.
- **Record what failed first.** Most useful spatial patterns only emerge after trying layouts that hide the point, force panning, or read as the wrong number of things. Recording those dead ends keeps the next author from walking into them.

## Catalog

| Shape | Storytelling job | Live example |
|---|---|---|
| [Forked Comparison](forked-comparison.md) | Contrast two ways of meeting one shared goal (Then vs. Now, or Option A vs. Option B) so relative visual mass carries the thesis at a glance. | [Cognitive Tours — two architectures](https://judell.github.io/cognitive-tours/) (`maps/architecture/d-map.json`) |

### Candidate shapes under exploration

These shapes are observed in real maps or actively needed for open blank-slate problems, and are not yet written up as full entries (see [#6](https://github.com/judell/cognitive-tours/issues/6)):

1. **State-Flow Pipeline** — `Data → Operation → Data`, where each state of the data gets its own box, contrasted against the hub-and-spoke star (every Operation writing one shared Data box) that was tried and dropped in Bram Studio's [transcription pipeline](https://judell.github.io/cognitive-tours/?repo=judell/bram-studio&map=studio).
2. **Front-Door Constellation** — A non-linear home page for a living, multi-genre project with no predecessor to contrast against: Personas as entry points, Features as doors into deeper diagrams, and Goals, User Needs, Risks, and Decisions arranged spatially as a readable cloud rather than a fake sequence.
3. **Door-and-Zoom** — Parent boxes opening sub-diagrams, with shared waypoints reappearing as `appearances` to anchor the boundary inputs and outputs across levels.

## Anatomy of a pattern entry

Each shape in `docs/patterns/<slug>.md` covers:

- **Glance-read** — What the reader's eye grasps in two seconds, before opening a card.
- **When to use (and when not to)** — The kind of story this shape fits, and where it breaks down.
- **Spatial grammar** — Anchors, zones, symmetry or asymmetry, single-canvas vs. doors, and edge styling.
- **Element mix** — Which waypoint types carry the story and how they relate spatially.
- **Tour choreography & felt pacing** — How guided tours walk the canvas and reinforce the visual argument.
- **What failed first (anti-patterns)** — Concrete drafts tried and abandoned, with commit or session receipts where available.
- **Live examples** — Published `?repo=<owner>/<name>&map=<folder>` links and local map paths.

## Prior art

- **Margaret-Anne Storey et al.** — The direct research lineage behind this toolkit:
  - Storey, Fracchia & Müller, [*Cognitive Design Elements to Support the Construction of a Mental Model During Software Exploration*](https://doi.org/10.1016/S0164-1212(98)10055-9) (*Journal of Systems and Software*, 1999) — cognitive design elements for preserving spatial orientation and building mental models across nested views (SHriMP).
  - Storey, Cheng, Bull & Rigby, [*Shared Waypoints and Social Tagging to Support Collaboration in Software Development*](https://doi.org/10.1145/1180875.1180906) (*CSCW*, 2006) & Cheng, Desmond & Storey, [*Presentations by Programmers for Programmers*](https://doi.org/10.1109/ICSE.2007.67) (*ICSE*, 2007) — shared waypoints (TagSEA) and guided code tours.
  - Grammel, Tory & Storey, [*How Information Visualization Novices Construct Visualizations*](https://doi.org/10.1109/TVCG.2010.164) (*IEEE TVCG*, 2010) — empirically documents the blank-slate barrier when translating questions into visual structure and the value of concrete examples.
  - Storey, [*From Technical Debt to Cognitive and Intent Debt*](https://queue.acm.org/doi/10.1145/3807966) (*ACM Queue*, 2026) & [*Cognitive Tours: Making Understanding a Deliverable in AI-Assisted Development*](https://arxiv.org/abs/2611.08456) (arXiv, 2026).
- **Kurt Vonnegut, [*The Shapes of Stories*](https://www.youtube.com/watch?v=GOGru_4z1Vc)** (2004 Case Western lecture; also in *A Man Without a Country*, 2005) — The namesake: stories have simple, recognizable visual shapes you can sketch on a board (*Man in Hole*, *Boy Meets Girl*, *Cinderella*).
- **Christopher Alexander, Sara Ishikawa & Murray Silverstein, [*A Pattern Language*](https://en.wikipedia.org/wiki/A_Pattern_Language)** (Oxford University Press, 1977) — The pattern-library form: naming recurring spatial solutions, stating the context and forces behind each one, and linking smaller and larger patterns into a shared vocabulary.
- **Ward Cunningham, [Portland Pattern Repository & C2 Wiki](https://wiki.c2.com/?WelcomeVisitors)** ([c2.com/ppr](http://c2.com/ppr/), 1995) — Brought Alexander's pattern language into software as a living, community-authored repository (and invented the wiki to hold it): the direct ancestor of an opt-in, community-grown catalog of story shapes.
- **Greg Wilson, [*Teaching Tech Together* — Concept Maps](https://teachtogether.tech/en/index.html#s:memory-concept-maps)** (free online book, Chapter 3, plus [Appendix: Example Concept Maps](https://teachtogether.tech/en/index.html#s:conceptmaps)) — Externalizes mental models as small graphs of concepts and labeled links sized to working memory (~7±2 items), explicitly **separating content from order** (*"people rarely wind up teaching things in the order in which they first drew them"*).
- **Edward Segel & Jeffrey Heer, [*Narrative Visualization: Telling Stories with Data*](https://doi.org/10.1109/TVCG.2010.179)** (*IEEE TVCG*, 2010; [PDF](http://vis.stanford.edu/files/2010-Narrative-InfoVis.pdf)) — Maps seven visual storytelling genres across the *author-driven* vs. *reader-driven* spectrum (such as the "martini glass": guide first, then open the canvas to explore), directly paralleling guided tours over an explorable map.
- **Daniel L. Moody, [*The "Physics" of Notations*](https://doi.org/10.1109/TSE.2009.67)** (*IEEE TSE*, 2009) — Cognitive principles for software visual notations: *graphic economy* (too many symbol kinds defeat a glance-read), *perceptual discriminability*, and *dual coding* (combining icons, spatial layout, and text).
- **Barbara Tversky, [*Visualizing Thought*](https://doi.org/10.1111/j.1756-8765.2010.01113.x)** (*Topics in Cognitive Science*, 2011) — How spatial organization itself carries meaning (proximity, alignment, containment, axes, visual mass) before a reader parses a single sentence.
- **John M. Carroll & Mary Beth Rosson, [*Getting Around the Task-Artifact Cycle: How to Make Claims and Design by Scenario*](https://doi.org/10.1145/146802.146834)** (*ACM TOIS*, 1992), alongside **Gojko Adzic's [*Impact Mapping*](https://www.impactmapping.org)** (2012) and **Teresa Torres's [*Opportunity Solution Trees*](https://www.producttalk.org/opportunity-solution-trees/)** — Visual structures connecting personas, goals, needs, and features, while claims analysis insists on showing upsides *and* downsides — where Risk and Decision belong.
